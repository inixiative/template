# Hooks

<!-- toc:start -->

## Contents

- [Mutation Lifecycle](#mutation-lifecycle)
  - [Hook Options](#hook-options)
  - [Action Types](#action-types)
- [Registering Hooks](#registering-hooks)
  - [Run order](#run-order)
- [Application Hooks](#application-hooks)
- [Audit Log](#audit-log)
  - [Enabling Audit for a Model](#enabling-audit-for-a-model)
  - [Data Captured](#data-captured)
  - [Field Processing Pipeline](#field-processing-pipeline)
  - [Reading the Log](#reading-the-log)
  - [Soft Delete Detection](#soft-delete-detection)
  - [Registries](#registries)
  - [Actor Context](#actor-context)
- [Webhooks](#webhooks)
  - [Enabling Webhooks for a Model](#enabling-webhooks-for-a-model)
  - [How It Works](#how-it-works)
  - [Tenancy (AUTH-006 stopgap)](#tenancy-auth-006-stopgap)
  - [Webhook Payload](#webhook-payload)
  - [Calling a Public URL](#calling-a-public-url)
  - [Storing a Public URL](#storing-a-public-url)
  - [Retries](#retries)
  - [Circuit Breaker](#circuit-breaker)
  - [Poisoned Records](#poisoned-records)
  - [No-op Fields](#no-op-fields)
  - [Related Models](#related-models)
- [Cache Invalidation](#cache-invalidation)
  - [How It Works](#how-it-works)
  - [Parent edges](#parent-edges)
  - [Wildcard Keys](#wildcard-keys)
- [False Polymorphism](#false-polymorphism)
  - [Registry](#registry)
  - [Auto-Generated Validation](#auto-generated-validation)
  - [Request Validation](#request-validation)
  - [Validation Errors](#validation-errors)
- [Contact Rules](#contact-rules)
  - [Adding a Contact Type](#adding-a-contact-type)
- [Rules Registry](#rules-registry)
  - [applyWriteDataOverPreviousRow for Updates](#applywritedataoverpreviousrow-for-updates)
  - [Recursive Validation](#recursive-validation)
- [Ordered List](#ordered-list)
  - [Registry](#registry)
  - [What it covers](#what-it-covers)
  - [Soft-deleted rows](#soft-deleted-rows)
  - [Bulk-friendly by construction](#bulk-friendly-by-construction)
  - [Cache invalidation](#cache-invalidation)
  - [Scope strictness](#scope-strictness)
  - [Adding a Model](#adding-a-model)
  - [Limitations](#limitations)
- [Immutable Fields](#immutable-fields)
  - [**Global fields are always immutable**](#global-fields-are-always-immutable)
  - [**FK fields are automatically immutable**](#fk-fields-are-automatically-immutable)
  - [Refused once set](#refused-once-set)
  - [Why Strip Instead of Throw?](#why-strip-instead-of-throw)
- [Supported Operations](#supported-operations)
  - [Libraries that call createMany or updateMany](#libraries-that-call-createmany-or-updatemany)
- [Limitations](#limitations)
  - [Rules: Nested Updates Skip Validation](#rules-nested-updates-skip-validation)
  - [Rules: updateManyAndReturn Validates After](#rules-updatemanyandreturn-validates-after)
  - [Immutable Fields: Strips Unless Refused](#immutable-fields-strips-unless-refused)

<!-- toc:end -->


---

## Mutation Lifecycle

All Prisma mutations wrapped with before/after hooks via `mutationLifeCycle` extension.

### Hook Options

| Field | Type | Description |
|-------|------|-------------|
| `model` | string | Prisma model name |
| `action` | DbAction | create, update, delete, etc. |
| `args` | object | Prisma query args |
| `result` | object/array | Mutation result projected onto the model's columns (after only). An `include` on the write never reaches hooks, so `result` and `previous` have the same shape |
| `previous` | object/array | Previous state (if fetched) |

To read what a write sets, call `rowsBeingWritten({ action, args })` (`apps/api/src/hooks/shared/hookRows.ts`): it returns the rows as an array, coalesced across single and bulk `create`/`update` and both arms of an `upsert` (`isManyAction(action)` tells single from bulk). Hooks that need the written values read them there, not `args.data` by hand, which misses the bulk and upsert shapes.

### Action Types

| Action | result | previous |
|--------|--------|----------|
| `create`, `update`, `delete`, `upsert` | single | single |
| `createManyAndReturn`, `updateManyAndReturn`, `deleteMany` | array | array |

---

## Registering Hooks

```typescript
import { registerDbHook, DbAction, HookTiming } from '@template/db';

registerDbHook(
  'myHook',                           // Hook name
  'User',                             // Model (or '*' for all)
  HookTiming.after,                   // before or after
  [DbAction.create, DbAction.update], // Actions
  async ({ model, action, args, result, previous }) => {
    // Hook logic
  }
);
```

### Run order

Global (`'*'`) hooks wrap model hooks. Before a write, global hooks run first, then model hooks: `immutableFields` strips the fields an update may not change, and refuses its `refuse` fields, before any model hook validates the write, so a validator (`rules:update`, `contactRules:update`) only ever sees fields that will be written, and the outcome never depends on which validators read a stripped field. Its `refuseOnceSet` paths are checked after the write, on the stored rows ([Refused once set](#refused-once-set)). After a write, model hooks run first, then global hooks: `emailVersioning` (global) reads the audit row `auditLog` (model) has just written. Within each group, hooks run in registration order (`registerHooks()` in `apps/api/src/hooks/index.ts`). The rule is `orderHooks` in `packages/db/src/extensions/hookRegistry.ts`.

---

## Application Hooks

Registered in `apps/api/src/hooks/index.ts` via `registerHooks()` from both API and worker entry points:

| Hook | Purpose |
|------|---------|
| `artifactTree` | Keeps `ArtifactAncestor`, `ArtifactEffectivePermission`, and materialized `Artifact.effectiveReadAccess` / `Artifact.effectiveOperateAccess` in sync across `ArtifactPlacement`, `ArtifactPermission`, and `Artifact` (revive) mutations, reparents orphaned owned artifacts to their owner's `root` container when their last same-owner placement is deleted (`reparentOrphanedArtifacts`), forces `inherits = false` across owners, and evicts affected `Artifact` cache keys ([ARTIFACTS.md](ARTIFACTS.md)) |
| `attributes` | Enforces the 6-column Attribute write invariant, definition schema, and canonical sorted list deduplication on every model in `ATTRIBUTE_MODELS` (`registerAttributeValidationHook`, `packages/db/src/lib/attributes/hook.ts`; skips tombstone-only `{ deletedAt }` updates; see [SETTINGS.md](SETTINGS.md)) |
| `auditLog` | Immutable audit trail of all mutations on enabled models |
| `cache` | Marks the keys a mutation invalidates in the transaction's cache overlay; cleared at commit |
| `contactRules` | Per-type Contact validation + canonicalization (registry-driven) |
| `emailTemplateSlugReservation` | Keeps `admin` email template slugs disjoint from `default` and tenant tiers across writes (`apps/api/src/hooks/emailTemplateSlugReservation/hook.ts`), batching `db.findForUpdate` over sorted slugs |
| `entitlementLens` | On `Entitlement` (`create`, `createManyAndReturn`, `upsert`'s create): a `lens` must be a valid json-rules narrowing over the resource's base lens that never hides `id` (422 otherwise), whoever writes it ([PERMISSIONS.md](PERMISSIONS.md#lenses-keep-id-paths-merge-by-id)) |
| `fullDelegate` | On `Token` and `Integration`: a row written `full` gets `role: null` before the write, and its not-deleted entitlement rows are tombstoned after it. On `Entitlement`, a create whose target is a `full` delegate is refused (422 `full takes no entitlements`), whoever writes it |
| `immutableFields` | Strips immutable fields (FKs, `id`, `createdAt`) from updates, and refuses (422) an update that names a `refuse` field or changes a `refuseOnceSet` path that holds a value |
| `memberSelfGrant` | After an `OrganizationUser` or `SpaceUser` is created (`create`, `createManyAndReturn`, an `upsert` that creates), writes its self-grant as an `Entitlement` row, tombstoned with the member's own `deletedAt` when the member is created tombstoned. `memberSelfGrant:kept` refuses (422) tombstoning a not-deleted member's self-grant; only the member's own tombstone takes it ([PERMISSIONS.md](PERMISSIONS.md#the-member-self-grant)) |
| `orderedList` | Dense `[1..N]` position columns + soft-delete sentinels + bulk re-densify (registry-driven) |
| `ownerRootArtifact` | Eagerly provisions an `ArtifactKind.root` container whenever a `User`, `Organization`, `Space`, `OrganizationUser`, or `SpaceUser` is created (not soft-deleted) or revived ([ARTIFACTS.md](ARTIFACTS.md)) |
| `preventHardDelete` | Blocks `delete` / `deleteMany` on models that should only be soft-deleted |
| `defaultIntegrationFamilies` | Creates one family of each `DEFAULT_INTEGRATION_FAMILIES` key for every new integration owner (`User`, `Organization`, `OrganizationUser`, `Space`, `SpaceUser`) (`apps/api/src/hooks/defaultIntegrationFamilies/hook.ts`) |
| `publicUrl` | Holds every path in `PUBLIC_URL_MODELS` to `validatePublicUrl` on write, stored as the entry's `urlSchema` parses it ([Storing a Public URL](#storing-a-public-url)) |
| `integrationFamilyMembership` | Refuses an `Integration` create or upsert whose family (`integrationFamilyId` or a nested `integrationFamily: { connect }`) is missing, has another owner (owner model and every `polymorphicFkColumns` column must match), or is not the family the catalog names for the integration's provider (`apps/api/src/hooks/integrationFamilyMembership/hook.ts`) |
| `projectIntegrationOwner` | Enforces tenant-boundary ownership (same organization; same space for a space-scoped integration; a person's integration on their own project, never on another person's, and on a project no person owns only for a `projectPerUser` provider) on `ProjectIntegration` creates and upserts (`apps/api/src/hooks/projectIntegrationOwner/hook.ts`) |
| `projectIntegrationResource` | Cross-table consistency check on `ProjectIntegrationResource` writes delegating to `validateProjectIntegrationResources` (verifies `Project`, `IntegrationResource`, and optional `ProjectIntegration` belong to the same `Project` and `Integration` under the default deletion scope; immutability and `isIdentity` rules live in `immutableFields` and `rules`) (`apps/api/src/hooks/projectIntegrationResource/hook.ts`) |
| `ruleReference` | Keeps `RuleReference` edges in step with each rule-bearing column (`RULE_REFERENCE_SURFACES`, `apps/api/src/hooks/ruleReference/surfaces.ts`: email templates and components, segment `conditions`, `Entitlement.where` read through `entitlementWhereLens`, which names the entitled record by id) |
| `ruleReference:target` | Copies a named row's `deletedAt` onto the edges that name it, for every edge in `NAMING_EDGES` (`targetHook.ts`): `RuleReference.targetDeletedAt` and `Entitlement.sourceDeletedAt`. A purged row is left to the null FK |
| `rules` | Declarative validation via `@inixiative/json-rules` (registry-driven) |
| `segmentConditions` | Segment `conditions` required, validated by `validateSegmentConditions` (against `segmentRuleLens`, compiled with `resolvedCustomerRelationshipLens(ownerModel, …)`) + normalized on write; refuses self-reference, path-read references, and references to segments the owner does not hold as not-deleted rows |
| `segmentMemberOwner` | A SegmentMember's customer relationship must belong to the segment's owner as its provider |
| `softDeleteCascade` | Cascades `deletedAt` to owned children (`tombstoneChildren` in `apps/api/src/hooks/softDeleteCascade/tombstoneChildren.ts`; shared `deletedAt` timestamp = the revive group; revive matches it exactly). Revivals execute as a topological parents-before-children cascade (`reviveOrder` in `reviveGraph.ts`, `reviveCascade` in `reviveCascade.ts`) so multi-parent diamonds (e.g. `Integration` → `{ProjectIntegration, IntegrationResource}` → `ProjectIntegrationResource`, or `Organization` → `{OrganizationUser, Space}` → `SpaceUser`) revive every reachable parent before its join rows, require all applicable soft-deletable parents of each reviving child to be not-deleted (`parentRelations`), and defer post-revive repair hooks (`runAfterReviveCascade`, e.g. `ownerRootArtifact`) until soft-deletable descendants finish reviving. Each delete/revive behavior has its own registry, keyed by the child model: `HARD_DELETE_ON_TOMBSTONE` (`@template/db` registries) hard-deletes ephemeral or derived rows that must not survive a revive — `Session`, `WebhookSubscription`, `WebhookEvent`, `RuleReference`, `Flow`, `ArtifactPlacement`, `ArtifactAncestor`, `ArtifactEffectivePermission`; `REGENERATE_ON_REVIVE` rebuilds the derived ones (`RuleReference`, `ArtifactPlacement` placed fresh at root) when the parent is revived; `SINGLETON_ON_REVIVE` (`@template/db` registries, e.g. `ProjectIntegrationResource.isIdentity`; enforced by `reviveModelRows.ts`) locks candidate singleton scopes and demotes colliding conditional singletons on cascaded revive instead of failing with a unique constraint error while preserving non-colliding rows; `SKIP_REVIVE` (`@template/db` registries: `Token`, `TwoFactor`, `Passkey`) tombstones a row with its parent and never revives it (a grant has to be issued again), and the cascade never reaches its children (a token's entitlement rows stay dead); `CLOSE_ON_PARENT_DELETE` closes a child instead of burying it: its open rows get the close written and nothing is tombstoned, so every row stays as the record (an `Inquiry` whose party is tombstoned is canceled unless already decided), and every parent of such a model must be soft-delete; `CASCADE_EXEMPT` lists the reference relations that never cascade (every `Entitlement` source, every `RuleReference` target, `ResourceBinding.sourceArtifact`, `CustomerRelationship.customer*`); `validateDeleteBehavior` refuses an inconsistent registry or revivable-graph cycle at boot; `unclassifiedChildViolations` names a child of a soft-delete parent with none of these behaviours, which the cascade would leave not-deleted under a deleted parent ([DATABASE.md](DATABASE.md#soft-delete-cascade-every-child-is-classified)) |
| `tagOwnerCategory` | A created Tag's ownerModel + FK must match its TagCategory's owner. A tag never moves: `tagCategoryId` is refused on update (422) and the owner fields are stripped |
| `webhooks` | Webhook delivery on mutations (post-commit) |

In `apps/api/src/hooks/falsePolymorphism/`, `toRules.ts` and `toImmutableFields.ts` are **not** runtime hooks — they are transformers that inject polymorphism constraints into the rules and immutableFields registries at module load time — while `ancestorOwnerColumnsHook.ts` (`registerAncestorOwnerColumnsHook`) is registered as a runtime hook in `apps/api/src/hooks/index.ts`.

---

## Audit Log

Automatic, tamper-evident record of all database mutations for enabled models.

### Enabling Audit for a Model

```typescript
// packages/db/src/registries/auditEnabledModels.ts
export const AUDIT_ENABLED_MODELS: AuditSubjectModel[] = [
  AuditSubjectModel.User,
  AuditSubjectModel.Organization,
  // ...
];
```

### Data Captured

| Field | Description |
|-------|-------------|
| `action` | `create`, `update`, or `delete` |
| `subjectModel` | Which model was mutated |
| `before` / `after` | The record's own columns (filtered + masked). Never its relations: an `include` on the write is dropped, so a snapshot never embeds related rows or earlier audit history |
| `changes` | Field-level diff for updates only |
| `actorUserId` | `actingUser(c)`: the JWT's or spoofed user, or the user of an acting User token (a member's, organization's, space's or integration's token names none) |
| `actorSpoofUserId` | The superadmin spoofing, when spoofing |
| `actorTokenId` | The acting token (nulled when the token is deleted) |
| `actorJobName` | Background job name (if triggered by a job) |
| `actorIntegrationId` | The integration the actor acted through (its token's owner key, or a job's payload) |
| `actor` | The permission actor, `permix.getActor()`: `{ model: 'User' \| 'Token', record }`, the row `actorFromRecordOmittingSensitiveFields` sanitized (sensitive fields removed); survives the token's deletion |
| `ipAddress` / `userAgent` | Request metadata |
| `sourceInquiryId` | Inquiry that caused the mutation (if applicable) |
| `contextOrganizationId` / `contextSpaceId` / `contextUserId` | The mutated record's tenancy, for filtering the log: its own `organizationId` / `spaceId` / `userId`, or, for a child with none ([parent edges](DATABASE.md#parent-edges)), its parent's (`fetchRowsCarryingTenantColumns`, `apps/api/src/hooks/auditLog/fetchRowsCarryingTenantColumns.ts`). An entitlement row is filed under its holder's tenancy, so an organization's audit view shows the entitlements its members' tokens gained and lost |
| `subject*Id` | The mutated record, by `subjectModel` |

### Field Processing Pipeline

`buildAuditEntry` (`apps/api/src/hooks/auditLog/hook.ts`) runs each record through:

1. **Filter** (`omitNoopFieldsForAudit` → `omitRegisteredFields`) — strip noop fields (`updatedAt`, `lastLoginAt`, `lastUsedAt`, ordered-list positions). Both sides are already column-only: the mutation lifecycle projects `result` through `pickColumns`.
2. **Diff** — for updates, `computeDiff` compares the filtered, **unmasked** before/after, so a change to a sensitive column is still detected.
3. **Empty-diff guard** — an update whose diff is empty (only noop fields changed) writes no audit log.
4. **Mask** — `maskSensitiveFields` masks sensitive columns (passwords, token hashes, encrypted columns) in `before`/`after` with `[MASKED]`, and `maskSensitiveFieldsInChangeDiff` masks both sides of a changed sensitive field in `changes`.

`maskSensitiveAndOmitNoopFieldsForAudit` (omit + mask) builds the same column-only snapshot for the email-versioning hook.

### Reading the Log

`GET /api/admin/auditLog` (`apps/api/src/modules/admin/auditLog`) pages the log newest first, filtered like any admin list (`searchFields[contextOrganizationId]=…` is an organization's view). `historyModel` + `historyId` narrow it to one record's history: the record's own entries and those of every registered child whose parent it is, in one stream (`auditHistoryWhere`). A child is joined through its row, tombstones included, so a token's history keeps the entitlement rows it lost.

### Soft Delete Detection

If a mutation transitions `deletedAt` from `null` to a timestamp, it is recorded as a `delete` action regardless of the underlying `DbAction`.

### Registries

```typescript
// packages/db/src/registries/auditEnabledModels.ts — opt-in models
// packages/db/src/registries/sensitiveFields.ts — sensitive fields per model
// packages/db/src/registries/noopFields.ts — noise fields per model (shared with webhooks/cache)
```

### Actor Context

Actor info is scoped in async-local storage around the request:

```typescript
import { auditActorContext } from '@template/db/lib/auditActorContext';

auditActorContext.scope(
  {
    actorUserId: (user ?? token?.user)?.id,
    actorSpoofUserId: spoofedBy?.id,
    actorTokenId: token?.id,
    actor: token ? { token: { id, name, keyPrefix, ownerModel, userId, organizationId, spaceId, integrationId } } : null,
    integrationId: token?.integrationId,
    ipAddress: c.req.header('x-forwarded-for'),
    userAgent: c.req.header('user-agent'),
    sourceInquiryId: inquiry?.id,
  },
  () => next(),
);
```

The store carries the actor and the callback's deleted-row visibility separately. Copying the actor into an event preserves identity only. Hooks inherit the scope captured when the transaction opened. Use `db.withDeleted` around the specific query that needs deleted rows, such as the webhook lookup for relationships deleted in the same cascade.

---

## Webhooks

Automatic webhook delivery on database mutations.

### Enabling Webhooks for a Model

```typescript
// packages/db/src/registries/webhook/enabledModels.ts
export const webhookEnabledModels: WebhookModel[] = [
  WebhookModel.CustomerRelationship,
];
```

### How It Works

1. A mutation runs the `webhookDelivery` hook (after the write; jobs are scheduled with `db.onCommit`). It acts when the model is webhook-enabled, or when `webhookRelatedModels` lists it as a party of one
2. The hook determines each changed row's parties from the model's false-polymorphism axes. A CustomerRelationship's parties are its customer and its provider. A related row (a User, Organization or Space) takes the counterparty of every not-deleted CustomerRelationship it sits on, on either axis
3. It loads only the active subscriptions owned by those parties, and enqueues one `sendWebhook` job per (subscription, changed row), skipping the write's origin integration and no-op updates
4. The job signs the payload with RSA-SHA256 and delivers it

### Tenancy (AUTH-006 stopgap)

A subscription receives a CustomerRelationship change when its owner (User, Organization or Space) is one of its two parties. It receives a party's own change when its owner is that party's counterparty on a not-deleted CustomerRelationship: a provider hears its customers, a customer hears its providers. The changed party does not hear its own change, and nothing travels past one CustomerRelationship. A row that sits on several CustomerRelationships, or on both axes, reaches each subscription once. A soft delete (`deletedAt` set) is delivered as `delete`. When a party is soft-deleted, its counterparties still hear it through CustomerRelationships the cascade tombstoned with the same `deletedAt`; CustomerRelationships deleted earlier stay silent. An organization does not yet hear about the CustomerRelationships of its spaces (no inheritance), and `sendWebhook` does not re-check the relationship at delivery time. Both are part of `tickets/AUTH-006-webhook-tenant-isolation.md`.

### Webhook Payload

```typescript
{
  model: 'User',
  action: 'create' | 'update' | 'delete',
  resourceId: '...',
  data: { ...columns },
  previousData: { ...columns },  // For updates only
  timestamp: '2024-01-15T12:00:00.000Z'
}
```

Headers: `Content-Type: application/json`, `X-Webhook-Signature: <base64>`

### Calling a Public URL

Call a URL the platform did not choose (a webhook subscription's, an integration's
`configuration.url`) with `publicUrlFetch` (`apps/api/src/lib/publicUrl/publicUrlFetch.ts`), never a
bare `fetch`. It is `fetch` with the check in front: it takes what `fetch` takes, so it is also
what a client that accepts a `fetch` is given:

```ts
await publicUrlFetch(subscription.url, { method: 'POST', body });
```

It applies the public URL policy (`validatePublicUrl`: https, no localhost, `.internal`, `.local`
or literal private address), resolves the hostname, refuses it when any address is private
(`isPrivateAddress`), and sends the request to the address it checked, with the hostname kept for
the `Host` header and the TLS certificate. Why the same call resolves and sends: a check followed
by a separate `fetch` resolves the name twice, and a receiver who controls its DNS can answer the
check with a public address and the request with an internal one. Redirects are never followed,
because the next hop has not been checked: one is an error, or the 3xx response itself when the
caller passes `redirect: 'manual'`. Local development checks nothing
(`isPublicUrlPolicyEnforced`), so a local receiver works.

A refusal throws before anything is sent; `sendWebhook` records it like any other failure to reach
the receiver.

### Storing a Public URL

A model that stores such a URL lists its path in `PUBLIC_URL_MODELS`
(`apps/api/src/hooks/publicUrl/registry.ts`), and the `publicUrl` hook holds every listed path to
the policy (`validatePublicUrl` alone, no DNS) on every write, so a URL that could never be called
is refused with a 422 when it is stored. A new stored URL is one registry entry: no hook of its own
and no check in its route schema.

List only a URL the platform did not choose and that must be public. A URL that may be local, or
one the platform builds itself, is left out of the registry and nothing checks it; the hook never
branches on which row it is. An entry holds its path on every row of the model
(`Integration.configuration.url` is every provider's), so a value that may be local is stored at a
path the registry does not list.

```ts
export const PUBLIC_URL_MODELS: Partial<Record<ModelName, PublicUrlEntry[]>> = {
  Integration: [
    { path: 'configuration.url', label: 'Integration URL', urlSchema: integrationBaseUrlSchema },
  ],
  ResourceBinding: [{ path: 'url', label: 'Resource binding URL' }],
  WebhookSubscription: [{ path: 'url', label: 'Webhook URL' }],
};
```

- `path` is a column, or a dotted path into a JSON column.
- `label` starts the refusal message (`Webhook URL must use https`).
- `urlSchema` (optional) parses the value before the policy reads it, and the parsed value is what
  is stored (422 when it does not parse). The integration URL is stored as `integrationBaseUrlSchema`
  (`@inixiative/integrations`) writes it, one spelling with a trailing slash, because paths are
  joined onto it. Without one the value only has to be a string.

That the integration URL cannot move once set is `refuseOnceSet`
([Refused once set](#refused-once-set)), not this hook.

`validateIntegrationConfiguration` (`apps/api/src/modules/integration/validations/`) answers another
question on the API's create and update: is the submitted configuration complete for its provider.
It is not held on every write, because a configuration may be stored before it is complete (an
integration whose URL the platform fills in once it exists), and the hook is what holds whatever
any writer stores at the path.

### Retries

A delivery is one `sendWebhook` job, and its BullMQ attempts (the queue default: 3, exponential
backoff from 5 s) are its retry cycle. A failure that says the receiver could not take it right now —
a network error or timeout, any 5xx, 404 or 429 — is recorded as a `retrying` event and rethrown, so
BullMQ retries the job. The last attempt (`isFinalAttempt(ctx.job)` in `jobs/`) records the final outcome
as `unreachable` (or `error` for a 429) and the job completes. Every other failure is final on its
first attempt and is not retried: a blocked redirect, 401 and 403 are configuration the receiver has
to change, and 400 / 422 are about the record's content, so resending the same bytes gets the same
answer (see [Poisoned Records](#poisoned-records)).

### Circuit Breaker

After 5 consecutive failed deliveries, the subscription auto-disables (`isActive = false`). Only
final events count: `retrying` attempts are left out, so a retry cycle counts once, as its outcome.

### Poisoned Records

On a subscription with an `integrationId`, one record the receiver keeps rejecting is poisoned
instead of tripping the circuit. A rejection is an `error` event with `httpStatus` 400 or 422
(`RECORD_REJECTION` in `sendWebhook.ts`); rejections are never retried, so each one is a delivery.
Other failures such as redirects, 401, 403 or 429 do not count, and neither do `unreachable` or
`retrying`. When a record has 3 rejections since its own last
success, and some other record has delivered since the first of them, `poisonIntegrationRecord`
stamps `IntegrationRecord.poisonedAt`. `isIntegrationRecordPoisoned({ integrationId, recordModel, recordId })`
(`apps/api/src/modules/integration/services/isIntegrationRecordPoisoned.ts`) is the check: `sendWebhook`
calls it first, and later deliveries of that record are skipped before signing,
with no `WebhookEvent` and nothing fed to the circuit. Nothing clears the stamp yet. See
`tickets/archived/INFRA-032-webhook-poisoned-records.md`.

### No-op Fields

`NOOP_FIELDS` (`packages/db/src/registries/noopFields.ts`) lists the fields whose change is not worth recording or firing. Audit, cache, webhooks and `isNoOpUpdate` share it. A field listed here is:

1. **Left out of webhook payloads** - with the sensitive and internal fields (`WEBHOOK_EXCLUDED_FIELDS`)
2. **Omitted before the audit diff** - changing only it writes no AuditLog entry
3. **Treated as a no-op** - an update that touches only no-op fields skips the cache, webhook and audit hooks

```typescript
// packages/db/src/registries/noopFields.ts
const NOOP_FIELDS_BASE: FieldRegistry = {
  _global: ['updatedAt'],
  User: ['lastLoginAt'],
  Token: ['lastUsedAt'],
  Passkey: ['lastUsedAt', 'counter'],
  EmailTemplate: ['missingComponentSlugs'],
  EmailComponent: ['missingComponentSlugs'],
  Artifact: ['effectiveReadAccess', 'effectiveOperateAccess'],
};

export const NOOP_FIELDS: FieldRegistry = unionRegistries(
  NOOP_FIELDS_BASE,
  orderedListFieldsByModel(),
);
```

Use cases:
- **Timestamps** (`updatedAt`, `lastUsedAt`) - change on every write, carry no meaning
- **Presentation-only state** (ordered-list `position`) - folded in from the orderedList registry; the `orderedList` hook owns cache invalidation for ordering cascades (see [Ordered List](#ordered-list))

Sensitive columns are not no-op fields: they are `SENSITIVE_FIELDS`, which audit masks and webhooks leave out.

### Related Models

A party's own row changes reach its counterparties on its CustomerRelationships. Each party model is registered on both axes:

```typescript
// packages/db/src/registries/webhook/relatedModels.ts
export const webhookRelatedModels: Record<string, FlexibleRef[]> = {
  User: [
    { model: 'CustomerRelationship', axis: 'customerModel', value: 'User' },
    { model: 'CustomerRelationship', axis: 'providerModel', value: 'User' },
  ],
};
```

Private fields of a party stay off the row (a settings or config table that is not related), or are listed in `INTERNAL_FIELDS` (`User.platformRole`), which `WEBHOOK_EXCLUDED_FIELDS` drops from webhooks. A change that touches only dropped fields emits nothing.

---

## Cache Invalidation

Automatic cache clearing on mutations via `cacheKeysByModel`.

**Note**: Cache invalidation shares the same no-op detection logic as webhooks (`isNoOpUpdate`). If only no-op fields changed (see [No-op Fields](#no-op-fields)), cache clearing is skipped.

### How It Works

```typescript
// hooks/cache/constants/cacheKeysByModel.ts
export const cacheKeysByModel: CacheKeysByModel = {
  User: (r) => [cacheKey('user', r.id), cacheKey('user', { email: r.email })],
  Token: (r) => [cacheKey('token', { keyHash: r.keyHash }), cacheKey('token', r.id)],
  // ...
};
```

On mutation, the hook marks the keys of both the previous and the resulting row in the transaction's cache overlay (`queueCacheClear` → `markCacheWritten`). They are cleared when the transaction commits, before its held locks are released and before its `db.onCommit` batches; a failed clear makes `db.txn` throw after those batches run ([REDIS.md - fetchThroughCache() inside a transaction](./REDIS.md#fetchthroughcache-inside-a-transaction)).

### Parent edges

A child whose change is a change to its parent names that parent once, in the parent edge registry (`packages/db/src/registries/parentEdges.ts`, [DATABASE.md](DATABASE.md#parent-edges)). `Entitlement`'s parent is its target: the hook loads the parent rows (`fetchParentRows` (`db.withDeleted`, so a target dying in the same write still has its keys found) and clears their `cacheKeysByModel` keys too, so a token's sign-in cache (`token:keyHash`), an integration's or member's hydrated row and the user's `organizationUsers` / `spaceUsers` lists drop as soon as an entitlement row is written or tombstoned. The rows have to be loaded because after-hooks see a write's own columns only (`pickColumns`), and a token's key is its `keyHash`, which the entitlement row doesn't carry.

### Wildcard Keys

```typescript
cacheKey('user', userId, [], true)  // → cache:user:id:abc:*
```

A wildcard clear cancels the `fetchThroughCache()` computes in flight under its pattern (found by their
single-flight locks), then scans and deletes. Prefer exact keys in the reference map: an exact clear
is one Lua call, a wildcard clear is two scans.

---

## False Polymorphism

"False polymorphism" uses a type enum + separate FK fields instead of a single polymorphic `ownerId`. This enables real FK constraints and type-safe relations. See [DATABASE.md](DATABASE.md#false-polymorphism) for schema conventions.

### Registry

Single source of truth in `@template/db` - used by both validation hooks and DB constraints:

```typescript
import { PolymorphismRegistry } from '@template/db';

// packages/db/src/registries/falsePolymorphism.ts
PolymorphismRegistry = {
  Token: {
    axes: [{
      field: 'ownerModel',
      fkMap: {
        User: ['userId'],                          // Requires userId only
        Organization: ['organizationId'],          // Requires organizationId only
        OrganizationUser: ['organizationId', 'userId'],  // Requires both
      },
    }],
  },
  WebhookSubscription: { ... },
  Inquiry: { ... },  // sourceModel + targetModel axes
} as const;
```

### Auto-Generated Validation

The registry auto-generates:

1. **Rules** - Type field must be a valid enum value
2. **FK validation** - Required FK fields must be present and non-null
3. **Immutable fields** - Type field can't change after creation

### Request Validation

Use `polymorphicSchema` (`@template/db`) wherever a request names a false-polymorphic target, such
as a flow's bindings. It builds the Zod schema from the same registry the write rule
reads, so the request check and the database check cannot drift. Never hand-write
`z.object({ ownerModel, organizationId?, ... }).refine(...)` for a registered axis.

**What it produces.** A `z.discriminatedUnion` on the axis field with one strict arm per value.
Each arm carries exactly that value's FKs as `uuidV7Schema`:

```typescript
const integrationOwner = polymorphicSchema('Integration', 'ownerModel');
// { ownerModel: 'User', userId }
// | { ownerModel: 'OrganizationUser', organizationId, userId }
// | { ownerModel: 'Organization', organizationId }
// | { ownerModel: 'Space', organizationId, spaceId }
// | { ownerModel: 'SpaceUser', organizationId, spaceId, userId }
```

A missing FK, an FK from another arm, or an unknown key is a 422.

**Options.** Each one is checked against the registry at the type level and again when the schema
is built:

| Option | Does | Example |
|--------|------|---------|
| `only` | Keeps these values; the default is every value | `only: ['User', 'Organization', 'Space']` |
| `omit` | Drops a column from every arm, for one the server fills; sending it is a 422 | `omit: ['userId']` |
| `extend` | Adds fields shared by every arm; it may not redefine the discriminator or an axis FK | `extend: { returnUrl: appPathSchema.optional() }` |

**In a route body.** Route templates take a plain `ZodObject` `bodySchema`, so the route
declares the axis field and every FK as optional, and `polymorphicBodyRefinement`
(`#/lib/routeTemplates`) runs the strict per-arm check as its `bodyRefinement`. It takes the
same `only` and `omit`, checks only the axis columns, reads a `null` FK as absent (as the
write rule does), and fails with the standard validation 422:

```typescript
createRoute({
  model: Modules.me,
  submodel: Modules.integration,
  bodySchema: z.object({
    ownerModel: z.enum(['User', 'Organization', 'Space']),
    userId: z.string().optional(),
    organizationId: z.string().optional(),
    spaceId: z.string().optional(),
    provider: z.string(),
  }),
  bodyRefinement: polymorphicBodyRefinement('Integration', 'ownerModel', {
    only: ['User', 'Organization', 'Space'],
    omit: ['userId'],
  }),
  responseSchema,
});
// { ownerModel: 'Space', organizationId, spaceId, provider } passes
// { ownerModel: 'Space', organizationId, spaceId: null, provider } is a 422 at spaceId
// { ownerModel: 'Organization', organizationId, spaceId, provider } is a 422: spaceId is unrecognized
// { ownerModel: 'Organization', organizationId, spaceId: null, provider } passes
// { ownerModel: 'User', userId, provider } is a 422: userId is omitted, the server fills it
```

An omitted column must still be declared in `bodySchema`: a plain `z.object` strips undeclared
keys before the refinement runs, so an undeclared `userId` is dropped silently, not rejected.

**In flow bindings.** Bindings never carry the caller (see [FLOWS.md](FLOWS.md)), so omit
`userId` and take it from `steps`' context:

```typescript
const bindingsSchema = polymorphicSchema('Integration', 'ownerModel', {
  only: ['User', 'Organization', 'Space'],
  omit: ['userId'],
  extend: { returnUrl: appPathSchema.optional() },
});
// { ownerModel: 'User', returnUrl? }
// | { ownerModel: 'Organization', organizationId, returnUrl? }
// | { ownerModel: 'Space', organizationId, spaceId, returnUrl? }

steps: async (owner, { userId }) => {
  const target = owner.ownerModel === 'User' ? { ...owner, userId } : owner;
  // ...
};
```

An omitted column is gone from **every** arm, and nothing puts it back. Before writing, add the
caller to each arm whose registry entry needs that column. Otherwise the write rule rejects the row.

**Reading the parsed value.** Narrow on the discriminator; TypeScript knows each arm's FKs:

```typescript
if (owner.ownerModel === 'Space') owner.spaceId;
```

**Types.** The type helpers live in `packages/db/src/registries/polymorphicSchemaTypes.ts`, next to
the builder. You rarely name them, because inference gives the result type:

| Type | Is |
|------|----|
| `PolymorphicModel` | A model with a registered axis |
| `PolymorphicAxisField<Model>` | That model's axis fields (`'ownerModel'`) |
| `PolymorphicAxisValue<Model, Field>` | The allowed values on that axis |
| `PolymorphicFkColumn<Model, Field>` | Every FK column any value on the axis needs |
| `PolymorphicTarget<Model, Field, Value, Omitted>` | The union of arms, before `extend` |
| `PolymorphicSchema<...>` | The Zod type `polymorphicSchema` returns |
| `PolymorphicSchemaOptions<...>` | The `{ only, omit, extend }` argument |

**Edges:**

- Values with no FKs (`platform`, `admin`) get an arm that carries only the discriminator.
- Arms are strict, so put every other field in `extend` rather than intersecting the schema.
- Strict is a little tighter than the write rule: an explicit `null` on a foreign FK passes the
  rule's `isEmpty` check but is an unknown key here.
- One call covers one axis.
- `toRules.test.ts` checks the schema against the write rule for every model with a single axis.

### Validation Errors

```typescript
// Missing required FK
await db.token.create({
  data: { ownerModel: 'User' }  // Missing userId
});
// → Error: Token with ownerModel 'User' requires: userId

// Invalid type value
await db.token.create({
  data: { ownerModel: 'Invalid', userId: '...' }
});
// → Error: Invalid ownerModel value on Token
```

---

## Contact Rules

`contactRules` is a per-type validation + normalization hook for the `Contact` model. Unlike `rules` (one declarative condition per model), Contact has 22 types (phone, email, linkedin, github, telegram, …) each with their own input shape, canonical storage shape, and `valueKey` projection. The hook delegates to a registry instead of growing one giant rule.

```typescript
// packages/shared/src/contact/registry.ts
import { ContactRegistry } from '@template/shared/contact';

// Each entry implements ContactTypeDef<TInput, TStored>:
// - inputSchema:  loose accept (URL paste, structured input)
// - parseInput:   normalize loose → canonical
// - valueSchema:  strict canonical (post-parse safety net)
// - toValueKey:   projection used for indexing + uniqueness
// - subtype:      'forbidden' | 'optional' | 'required'
// - uniqueness:   'global-within-type' | 'per-owner'
// - display:      { label, icon (iconify slug) }
```

The hook fires for `create`, `createManyAndReturn`, `upsert`, `update`, and `updateManyAndReturn`. For each row it:

1. Looks up the def from `ContactRegistry[row.type]` (422 if unknown).
2. Enforces the subtype rule.
3. Parses `value` through `inputSchema` → `parseInput` → `valueSchema`.
4. Sets `valueKey = def.toValueKey(canonical)` so the per-owner unique constraint resolves.

A deleted contact is a tombstone, and the unique key still covers it, so the create routes (`me`, `organization`, `space` → `addContact`, `apps/api/src/modules/contact/services/addContact.ts`) lock the owner's row on the same `type` and `valueKey` (not-deleted or deleted, `db.findForUpdate` inside `db.withDeleted`) and upsert onto it: a tombstone is revived and starts fresh (verification, overrides and opt-ins reset), a not-deleted contact is rejected with a 409, and a key never seen gets a new row. `organizationCreateAuthProvider` upserts the same way on `(organizationId, provider, type)`, locking first because the secrets' encryption needs the row's id.

The `position` column is managed by the separate `orderedList` hook (see below) — Contact is registered against it, so position assignment, shifts, soft-delete sentinels, and bulk re-densification all happen automatically.

Update paths shadow-merge the partial update with `previous` so type-aware validation runs against the merged record, then mirror hook-computed fields (`value`, `valueKey`) back into `args.data`.

### Adding a Contact Type

1. Drop a def file in `packages/shared/src/contact/defs/<type>.ts` exporting `<type>Def: ContactTypeDef<...>`.
2. Add the type literal to the `ContactType` enum in `packages/db/prisma/schema/contact.prisma` and regenerate.
3. Register the def in `ContactRegistry` (`packages/shared/src/contact/registry.ts`).

No controller, route, or hook change needed — the hook discovers new types through the registry, and `GET /api/v1/contact/info` lists the new type's `input` / `value` JSON Schema and subtype rule.

A type whose contacts can arrive before their person has an account (an inbound WhatsApp message, say) also defines `toStubEmail`. `resolveUserByContact` (`apps/api/src/lib/identity/resolveUserByContact.ts`) returns the user that owns a contact of that type and value, or creates one with the stub email; a phone-keyed type builds it with `phoneToStubEmail(digits, type)` (`packages/shared/src/contact/stubEmail.ts`, `<digits>@<type>.<PROJECT_NAME>`). A type with no `toStubEmail` cannot stub-create a user (500). Don't invent placeholder emails at the call site.

---

## Rules Registry

Declarative validation using [@inixiative/json-rules](https://github.com/inixiative/json-rules):

```typescript
// hooks/rules/registry.ts
export const RulesRegistry = {
  Token: {
    field: 'ownerModel',
    operator: 'in',
    value: ['User', 'Organization', 'OrganizationUser'],
    error: 'Invalid ownerModel value on Token'
  },
};
```

### applyWriteDataOverPreviousRow for Updates

Updates are validated by merging `previous` record with update `data` using `applyWriteDataOverPreviousRow`. This handles Prisma's atomic operations:

```typescript
// Prisma update with atomic ops
await db.user.update({
  where: { id },
  data: {
    balance: { increment: 100 },  // Can't validate 100 alone
    tags: { push: 'new-tag' },
  },
});

// applyWriteDataOverPreviousRow computes final state for validation
applyWriteDataOverPreviousRow(
  { balance: 500, tags: ['a', 'b'] },           // previous
  { balance: { increment: 100 }, tags: { push: 'new-tag' } }  // update data
);
// Result: { balance: 600, tags: ['a', 'b', 'new-tag'] }
```

Supported Prisma operations: `increment`, `decrement`, `multiply`, `divide`, `set`, `push`

### Recursive Validation

Create operations validate nested creates recursively:

```typescript
// All nested creates are validated
await db.organization.create({
  data: {
    name: 'Acme',
    organizationUsers: {
      create: [
        { userId: '...', role: 'owner' },  // ← validated
        { userId: '...', role: 'member' }, // ← validated
      ],
    },
    tokens: {
      create: { name: 'API Key', ... },    // ← validated
    },
  },
});
```

Nested updates log a warning (can't fetch previous for each nested record without N+1 queries).

---

## Ordered List

Registry-driven hook that maintains dense `[1..N]` position columns for any model that opts in. Lives at `apps/api/src/hooks/orderedList/`, with the SQL primitives in `apps/api/src/lib/prisma/orderedList.ts`. Those primitives (`nextSortOrderRaw`, `insertAtRaw`, `compactAfterRemove`, `reDensifyNotDeleted`) are raw SQL that bypass the mutation lifecycle, so they are the hook's internals: to append, create the row with no position; to move it, update its position. Don't compute `MAX(position) + 1` at the call site.

### Registry

```typescript
// packages/db/src/registries/orderedList.ts
import { orderedListRegistry } from '@template/db';

export const orderedListRegistry: OrderedListRegistry = {
  Contact: {
    position: [...contactOwnerFields, 'type'],   // field → scope keys
  },
};
```

Lives in `packages/db/src/registries/` alongside the encryption and false-polymorphism registries so it can be composed into other db-level registries (notably `NOOP_FIELDS` — see [No-op Fields](#no-op-fields)). The hook implementations and SQL primitives still live in `apps/api/src/hooks/orderedList/` and `apps/api/src/lib/prisma/orderedList.ts`.

The key is the Prisma model name. The value maps each ordered field to its scope: an array of column names that partition rows into independent lists. For Contact, every `(userId|orgId|spaceId, type)` combination is its own list — `position` resets to 1 for each scope.

### What it covers

| Action | Behavior |
|---|---|
| `create` (single) | If `position` is null → append (MAX+1, `nextSortOrderRaw`). If provided → clamp to `[1, MAX+1]` and shift siblings up (`insertAtRaw`) |
| `createManyAndReturn` | One SELECT MAX (grouped per 500 scopes when multi-scope) + one CTE `UPDATE … FROM (VALUES …)` per non-empty scope that needs shifts; new rows are inserted at pre-computed positions |
| `update` | Soft-delete → sets `position` to the next distinct negative, compacts siblings. Restore → appends to not-deleted tail. Explicit position change → shifts only siblings using a predicate that excludes the target row, then Prisma writes the new position |
| `updateManyAndReturn` (BEFORE) | **Throws** if `data` writes any ordered field — bulk position arithmetic can't be reconciled with `[1..N]` semantics. Use single `update()` per row or chunk at the app layer |
| `updateManyAndReturn` (AFTER) | If `deletedAt` changed, filters `previousRows` by actual state transition (only rows that were not deleted get new negatives; only rows that were deleted get appended back). One `reDensifyNotDeleted` + one `bulkAssignNegatives` per scope on soft-delete; one `bulkAssignAppend` per scope on restore |
| `upsert` | Routes to create or update branch based on `previous` |
| `delete` / `deleteMany` | AFTER-hook re-densifies not-deleted survivors per scope via `ROW_NUMBER() OVER (ORDER BY position ASC, id ASC)` — single statement |

### Soft-deleted rows

Soft-deleted items keep a row but get a distinct **negative** position outside the not-deleted range, so the not-deleted `position > 0 AND deletedAt IS NULL` scope stays dense. Multiple deletes stack as `-1, -2, -3, …`. Restore takes the row back to `MAX(notDeleted) + 1`.

### Bulk-friendly by construction

Every bulk hook scales with scopes, not rows. Multi-scope `createManyAndReturn` reads all scope `MAX` values in one grouped query per 500 scopes and skips `UPDATE`s for empty or append-only scopes. Bulk soft-delete, bulk restore, and `deleteMany` run per scope regardless of batch size.

### Cache invalidation

Cascade shifts run as raw SQL (`UPDATE … RETURNING *`), which bypasses the mutation lifecycle extension entirely — so the `cache` hook never fires for them. And because `position` is in `NOOP_FIELDS` (folded in from this registry), the cache hook also skips ordering-only updates of the originating row as no-ops. To cover both paths, every cascade helper returns the affected rows; the `orderedList` hook marks the affected rows' keys in the transaction's cache overlay through `queueCacheClear` (`apps/api/src/hooks/cache/queueCacheClear.ts`), the same call the cache hook makes, and they are cleared at commit. Anything else that changes rows outside the lifecycle (a key change that reaches rows by `ON UPDATE CASCADE`) uses it too. Audit and webhooks naturally no-op on ordering-only diffs via the shared ignore registry.

### Scope strictness

`buildScope` throws if a registered scope key is missing or `undefined` on the row — no silent coalescing of "absent" and "explicitly null." Input rows on the create path are passed through `normalizeInputScope` at the boundary to materialize Prisma's "absent = insert NULL" semantics explicitly.

### Adding a Model

1. Register it in `orderedListRegistry` with `{ <fieldName>: [...scopeKeys] }`.
2. That's it — every relevant action picks it up automatically.

### Limitations

- Concurrent inserts into the same scope from separate transactions can race on `SELECT MAX(position)` and produce duplicate positions. Sort still resolves deterministically via `(position, id)` and a later bulk op will heal it. Mitigation (advisory lock) is documented inline at the bottom of `apps/api/src/lib/prisma/orderedList.ts`.
- `updateManyAndReturn` cannot write ordered fields directly. Use single updates.

---

## Immutable Fields

### **Global fields are always immutable**

`id` and `createdAt` are always stripped from updates across all models, regardless of the registry.

```typescript
// hooks/immutableFields/registry.ts
const GLOBAL_IMMUTABLE_FIELDS = ['id', 'createdAt'] as const;
```

### **FK fields are automatically immutable**

The hook auto-detects all foreign key fields from the Prisma schema and strips them from update data. You don't need to register FK fields manually.

```typescript
// hooks/immutableFields/registry.ts
export const ImmutableFieldsOverrides = {
  // Space.organizationId is normally immutable (it's a FK) but must be
  // updatable for the transferSpace inquiry handler
  Space: { exclude: ['organizationId'] },

  // A tag never moves between categories: naming another one is a 422.
  Tag: { ...polymorphismImmutableFields.Tag, refuse: ['tagCategoryId'] },

  // Other examples:
  // SomeModel: { exclude: ['categoryId'] },  // Allow this FK to change
  // SomeModel: { include: ['status'] },      // Make this non-FK immutable
};
```

**Important:** When a new inquiry handler needs to update a FK field (e.g. moving a resource between owners), add an `exclude` override here. The silent-strip behavior would otherwise make the `handleApprove` update a no-op with a 200 response, with no error.

`Entitlement` rows are immutable: an update naming `resource`, `actions`, `where`, `lens`, `sourcePath` or either axis is a 422; only `deletedAt` and `sourceDeletedAt` move.

`immutableFieldsForModel(model)` (`apps/api/src/hooks/immutableFields/registry.ts`) is the one list the hook strips: the global fields, the inferred FKs and the overrides, cached per model. Read it there rather than listing a model's fixed columns again. Every false-polymorphic axis field is added to it from `PolymorphismRegistry` (`polymorphismImmutableFields`, `apps/api/src/hooks/falsePolymorphism/toImmutableFields.ts`). On a model with dual polymorphism ids, the axis's FK columns and the materialized ones are also `refuse`d: an update that names one of them is a 422 "`<Model>.<field>` cannot change after create" instead of a silent strip (`fieldsRefusedAfterCreate`).

### Refused once set

A `refuseOnceSet` path may be written while it holds nothing; from then on an update that leaves it with another value, or none, is a 422 "`<Model>.<path>` cannot change once set" (`pathsRefusedOnceSet`). It is for a value that arrives after create and must then stay: `Integration` lists `configuration.url`, because the integration's stored credentials are sent to that URL, so moving it would hand them to a new destination (a different destination is a new integration). The path is a column or a key inside a JSON column. The check runs after the write, in the same transaction, and compares the stored row with the previous row, so it judges what was stored, after every hook that rewrites the value, and not how the update spelled it; its error rolls the write back. The other lists take columns only.

### Why Strip Instead of Throw?

Immutable fields are **silently stripped** rather than throwing errors because:

1. **Client convenience** - Clients can send full objects without filtering out immutable fields
2. **Partial updates** - Same payload shape works for create and update
3. **API stability** - Adding immutable fields doesn't break existing clients
4. **Idempotency** - Sending the same value back is harmless, not an error

If you need strict validation (throw on attempt to change), add the field to the override's `refuse` list (a 422); for a value that arrives after create and must then stay, add its path to `refuseOnceSet`; or use the Rules Registry for a conditional rule.

---

## Supported Operations

The mutation lifecycle wraps these Prisma operations:

| Operation | Supported | Notes |
|-----------|-----------|-------|
| `create` | ✅ | |
| `createManyAndReturn` | ✅ | |
| `createMany` | ❌ | Throws - use `createManyAndReturn` |
| `update` | ✅ | Fetches `previous` automatically |
| `updateManyAndReturn` | ✅ | Fetches `previous[]` automatically |
| `updateMany` | ❌ | Throws - use `updateManyAndReturn` |
| `upsert` | ✅ | Fetches `previous` if exists |
| `delete` | ✅ | Fetches `previous` automatically |
| `deleteMany` | ✅ | Fetches `previous[]` automatically |

`createMany`/`updateMany` are disabled because they don't return records, breaking hooks that need `result` (webhooks, cache invalidation).

### Libraries that call createMany or updateMany

Our code calls the `AndReturn` variants (`no-direct-bulk-writes.sh`). A library that writes through a db we hand it, such as BetterAuth's Prisma adapter, calls `createMany`/`updateMany` itself, so it gets `dbAcceptingCreateManyAndUpdateMany` (`packages/db/src/dbAcceptingCreateManyAndUpdateMany.ts`) instead of `db`:

- `createMany` runs as `createManyAndReturn` and `updateMany` as `updateManyAndReturn`, in the open transaction like any `db` write, so every hook runs and sees the rows; the caller gets `{ count }`.
- Every other operation passes through unchanged, and the plain `db` still blocks both.
- Each write reads its rows back, and `updateMany` also reads the rows before it. Hand it to libraries whose bulk writes touch a few rows (auth), not to a bulk importer.

---

## Limitations

### Rules: Nested Updates Skip Validation

Nested updates in a single operation can't be validated because we'd need to fetch `previous` for each nested record (N+1 queries):

```typescript
// ⚠️ Nested update.data skips rule validation
await db.organization.update({
  where: { id },
  data: {
    name: 'New Name',  // ← validated
    organizationUsers: {
      update: {
        where: { id: ouId },
        data: { role: 'admin' },  // ← NOT validated (logs warning)
      },
    },
  },
});
```

**Workaround**: Use explicit transactions with separate updates:

```typescript
await db.txn(async () => {
  await db.organization.update({ where: { id }, data: { name: 'New Name' } });
  await db.organizationUser.update({ where: { id: ouId }, data: { role: 'admin' } });
});
```

### Rules: updateManyAndReturn Validates After

For `updateManyAndReturn`, rules run **after** the mutation (in the same transaction) because we can't merge `previous` with update data for each record efficiently. If validation fails, the transaction rolls back.

A hook that refuses after the write (`rules:updateManyAndReturn`, `immutableFields:refuseOnceSet`) undoes it only by its error leaving the transaction. Code that catches a write's error inside a `db.txn` and carries on commits the refused write; let the error leave the transaction.

### Immutable Fields: Strips Unless Refused

By design, immutable field violations are silently fixed, not refused. Only a field on the model's `refuse` list, or a `refuseOnceSet` path that holds a value and the write changes, is refused (422); to refuse another, add it to one of the lists or use a rule.
