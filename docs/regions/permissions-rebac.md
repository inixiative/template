<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# ReBAC, record access and tenant rules: Warden knowledge (template)

**Routing:** Is this about template ReBAC, schemaMap, record access, row overrides, or tenant permission rules: schemaMap (packages/permissions/src/rebac/schema.ts keyed by db:<Model>), makeCheck / check / artifactEffectiveRole, storedPermissionRules, StoredPermissionRuleRefusedError, tenantPermissionRules / tenantPermissionRulesAbove / tenantPermissionRulesLens / actionsTenantMayExtend / sideCheckHeldBy / reasonRuleIsOffItsOwnSide (two-sided tenant rules), buildPermissionRulesSchema / tenantPermissionRulesSchema, ownerActions / chainedStandardActions / ownerTenant / ownerPrivateRead / ownerAccessReadBranches / ownerAccessOperateBranches (ProjectAccess: public | tenant | private), withoutAccessFields, actorFromRecordOmittingSensitiveFields, hydrate / hydrateMany (packages/db/src/hydrate/hydrate.ts), inquiryResourcePermission (INQUIRY_TYPES), settingResourcePermission, artifactResourcePermission, or @permissions(down / place / hydrate: false)? Jobs: writing or debugging a model permission rule, adding a new model to schemaMap, widening access via row permissionRules or tenantPermissionRules, adding ProjectAccess/Record Access, or hydrating records for check().

## Glossary

**schemaMap**
Template's single `SchemaMap` (`packages/permissions/src/rebac/schema.ts`) combining `schemaMapWithoutPermissions` with `permissions` keyed by `db:<ModelName>` (`db:User`, `db:Organization`, `db:Space`, `db:Project`, `db:Artifact`, `db:Setting`, `db:Inquiry`, etc.).

**check / makeCheck**
Template's ReBAC evaluator (`packages/permissions/src/rebac/check.ts`) built via `makeRebacCheck(schemaMap, { additionalRules: storedPermissionRules })`, injecting `actor:Clock`, `actor:Acting`, and `actor:<ActorModel>` supplied rows.

**storedPermissionRules**
`AdditionalRules` callback (`packages/permissions/src/rebac/storedPermissionRules.ts`) combining `tenantPermissionRulesAbove` with validation of row-level `permissionRules`, throwing `StoredPermissionRuleRefusedError` (HTTP 409) if any stored rule is invalid.

**tenantPermissionRules**
Additive `Json?` column on `User`, `Organization`, and `Space` allowing a tenant owner (`POST /{me,organization/:id,space/:id}/setTenantPermissionRules`) to widen schema actions for resources under that tenant (or on that tenant's side of a two-sided record like `Inquiry`).

**tenantPermissionRulesLens / actionsTenantMayExtend**
json-rules lens over `schemaMap` (`packages/permissions/src/rebac/tenantPermissionRulesLens.ts`) restricting which resources/actions a tenant may extend (never `own`, never permission-system models, never `Space.manage`, never private `OrganizationUser`/`SpaceUser` records).

**sideCheckHeldBy / reasonRuleIsOffItsOwnSide**
Guards in `packages/permissions/src/rebac/tenantPermissionRules.ts` requiring any tenant rule on a two-sided record (e.g. `Inquiry`) to hold a standard role check (`read`/`operate`/`manage`/`own`) on that tenant's own side relation.

**Record Access (`readAccess` / `operateAccess`)**
Two independent enums (`ReadAccess`: `private | tenant | public`; `OperateAccess`: `private | tenant`) used on `Project` and materialized on `Artifact` (`effectiveReadAccess`/`effectiveOperateAccess`), checked via `ownerAccessReadBranches` / `ownerAccessOperateBranches` and reflected in SQL via `fetchSubmodelAccessWhere`.

**withoutAccessFields**
Helper (`apps/api/src/lib/permissions/validateEntitlementGrants.ts`) stripping mutable access fields (`readAccess`, `operateAccess`, `effectiveReadAccess`, `effectiveOperateAccess`) from hydrated anchors during grant validation to prevent temporary-public privilege escalation.

**permissionRules / buildPermissionRulesSchema**
Additive per-row `Json?` override column validated at API boundaries with `buildPermissionRulesSchema(model, pick?)`.

**hydrate / hydrateMany**
Template's ReBAC hydrators (`packages/db/src/hydrate/hydrate.ts`) wired over `makeHydrator` + `fetchCachedRecordsWithTargetEntitlements` (`fetchManyThroughCache`) loading not-deleted to-one relations and declared `@permissions(down)` lists.

**ownerActions / chainedStandardActions**
Helpers in `packages/permissions/src/rebac/rebacSchemaRules.ts` generating standard `own -> manage -> operate -> read` chains and 3-owner (`user`/`organization`/`space`) fan-outs; 5-owner models (`Integration`, `Project`, `Artifact`) key explicitly on `ownerModel`.

**actorFromRecordOmittingSensitiveFields**
Helper (`packages/permissions/src/actorFromRecordOmittingSensitiveFields.ts`) constructing the Permix actor record stripped of `SENSITIVE_FIELDS`.

## 1. What this Warden covers

Relationship-based authorization in `template`: `schemaMap` (`db:<Model>`), `check` / `makeCheck`, `hydrate` / `hydrateMany`, `@permissions(down / place)`, owner-polymorphic rules, Record Access (`readAccess` / `operateAccess` / `withoutAccessFields`), row-level `permissionRules`, `tenantPermissionRules` (including two-sided rules and `tenantPermissionRulesLens`), and space -> organization delegation.

### When NOT to speak
- Role tiers, `Permix` installation, `Entitlement` DB rows, `changeEntitlements`, `validatePermission` / `validateSubmodelPermission` middleware -> `permissions-roles`.
- Member rows (`OrganizationUser` / `SpaceUser`), `memberSelfGrant`, or `memberRoleTransitions` -> `permissions-members`.
- Artifact-specific placement access, ancestor closure, or `transferArtifact` -> `artifacts`.
- Setting tree leaf permissions -> `settings-attributes`.
- `@inixiative/permissions` library internals -> `lib-permissions`.

## 2. The domain

Every authorization question in `template` reduces to `check(permix, model, hydratedRecord, actionOrRule)`. Rules widen additively in three layers: code `schemaMap` (floor) OR row `permissionRules` OR ancestor/side `tenantPermissionRules`, plus `Entitlement` rows consulted when the schema and table miss.

### Sibling comparison: how to widen access beyond the default owner walk

| Member | Use when | Not when |
|---|---|---|
| **`schemaMap` rule** | Every record of a model follows the same relationship or condition | Only one tenant or one row wants extra access |
| **Record Access (`readAccess` / `operateAccess`)** | A record toggles between `private`, `tenant`, and `public` visibility/operation (e.g. `Project`, `ArtifactPlacement`) and must reflect into SQL owner lists | Arbitrary custom conditions or per-principal grants |
| **`tenantPermissionRules`** | A tenant owner opens a resource across their whole org/space/user tenancy (or their side of `Inquiry`) within `tenantPermissionRulesLens` | Opening a single row (use `permissionRules`) or granting one specific principal (use `Entitlement`) |
| **Row `permissionRules`** | Per-row opt-in sharing (typically `read` only) on a specific record | Tenant-wide policy (use `tenantPermissionRules`) |
| **`Entitlement` row** | Scoped grant to one named holder (`Token`, `Integration`, `OrganizationUser`, `SpaceUser`) with optional `where` and `lens` | Changing what the schema accepts for everyone |

### Errors & refusals
- `StoredPermissionRuleRefusedError` (mapped to HTTP 409; reason logged, not leaked): a stored row `permissionRules` or `tenantPermissionRules` failed `validateActionRule` or `reasonRuleIsOffItsOwnSide`.
- HTTP 422 on `setTenantPermissionRules`: resource/action hidden by `tenantPermissionRulesLens`, non-positive rule, self-loop, or two-sided rule missing a check on the tenant's own side.
- HTTP 403 on `check()` failure (404 only when record does not exist).

## 3. Everything that exists here, by class

### Class `permissions-rebac`
- **schemaMap** `packages/permissions/src/rebac/schema.ts#schemaMap` [schema] Unified ReBAC `SchemaMap` keyed by `db:<ModelName>` | Say: "where are model permission rules defined", "add a model to rebac schema" | Use: `schemaMap.permissions['db:Project']` | Reach: `import { schemaMap } from '@template/permissions'`
- **check / makeCheck / artifactEffectiveRole** `packages/permissions/src/rebac/check.ts` [primitive] Bound ReBAC evaluator injecting `actor:Clock`, `actor:Acting`, `actor:<Model>` and `storedPermissionRules` | Say: "check if caller can act on a record" | Use: `check(permix, 'project', hydrated, 'operate')` | Reach: `import { rebacCheck } from '@template/permissions'`
- **storedPermissionRules / StoredPermissionRuleRefusedError** `packages/permissions/src/rebac/storedPermissionRules.ts` [helper] Validating `AdditionalRules` provider reading both `tenantPermissionRulesAbove` and row `permissionRules` | Say: "validate stored permission rules before check" | Use: passed to `makeRebacCheck` | Reach: `packages/permissions/src/rebac/storedPermissionRules.ts`
- **tenantPermissionRulesLens / actionsTenantMayExtend** `packages/permissions/src/rebac/tenantPermissionRulesLens.ts` [schema] Lens defining which resources/actions a tenant may extend | Say: "which resources can an org open with tenantPermissionRules" | Use: `actionsTenantMayExtend('Organization', 'db:Space')` | Reach: `packages/permissions/src/rebac/tenantPermissionRulesLens.ts`
- **buildPermissionRulesSchema / tenantPermissionRulesSchema** `packages/permissions/src/rebac/permissionRulesSchema.ts` [schema] Zod validators for row `permissionRules` and tenant `tenantPermissionRules` bodies | Say: "validate permissionRules request body" | Use: `buildPermissionRulesSchema('contact', ['read'])` | Reach: `packages/permissions/src/rebac/permissionRulesSchema.ts`
- **rebacSchemaRules helpers** `packages/permissions/src/rebac/rebacSchemaRules.ts` [helper] `ownerActions`, `chainedStandardActions`, `ownerTenant`, `ownerPrivateRead`, `ownerAccessReadBranches`, `ownerAccessOperateBranches`, `integrationAdministering`, `integrationAccess`, `memberRowActions`, `memberRoleWrite`, `memberRemoval`, `actorIsUser`, `actorMayCreateTokenAtOwnerWithRole`, `tokenAdministering` | Say: "owner-polymorphic permission rules", "project readAccess operateAccess rules" | Use: `ownerActions()` | Reach: `packages/permissions/src/rebac/rebacSchemaRules.ts`
- **hydrate / hydrateMany** `packages/db/src/hydrate/hydrate.ts` [primitive] Cached ReBAC hydrators over `fetchCachedRecordsWithTargetEntitlements` (`fetchManyThroughCache`) | Say: "hydrate a record or list before rebac check" | Use: `await hydrateMany('artifactPlacement', placements)` | Reach: `import { hydrate, hydrateMany } from '@template/db'`
- **withoutAccessFields** `apps/api/src/lib/permissions/validateEntitlementGrants.ts` [helper] Strips mutable access fields from hydrated anchors during entitlement grant validation | Say: "prevent privilege escalation when granting entitlements on public/tenant records" | Use: internal to `validateEntitlementGrants` | Reach: `apps/api/src/lib/permissions/validateEntitlementGrants.ts`
- **actorFromRecordOmittingSensitiveFields** `packages/permissions/src/actorFromRecordOmittingSensitiveFields.ts` [helper] Builds Permix actor payload without `SENSITIVE_FIELDS` | Say: "build safe actor record for permix" | Use: `actorFromRecordOmittingSensitiveFields('User', user)` | Reach: `import { actorFromRecordOmittingSensitiveFields } from '@template/permissions'`

## 4. The specifics, in full

## REBAC

### Schema

The schema is `schemaMap` in `packages/permissions/src/rebac/schema.ts`, keyed by resource (`db:User`, `db:Organization`, `db:Token`, ...), each with its `actions`. Rules shared across models are named helpers in `rebacSchemaRules.ts`:

| Helper | What it says |
|---|---|
| `actorMayPerformActionOnOwner(action, at?, owners?)` | the action on whichever owner `ownerModel` names |
| `ownerModelIsOneOf(owners, at?)` | the record's `ownerModel` is one of these |
| `actorManagesRecordUser(at?)` | `manage` on the record's `user` |
| `memberRowActions(tenant)` | a member row's actions |
| `memberRoleWrite(tenant)`, `memberRemoval(tenant)` | writing a member's role; removing a member |
| `integrationAdministering`, `integrationAccess` | `db:Integration`'s `create`, `manage`, `delete`, `delegateFull`; its `operate` and `read` |
| `ownerTenant(action, at?)`, `ownerPrivateRead(at?)` | tenant `read`/`operate` (`Organization`, `Space`, `OrganizationUser`, `SpaceUser` via `${at}organization` / `${at}space`) and private-owner `read`, shared by `readAccess`/`operateAccess` rules (e.g. `db:Project`) |
| `integrationRoleWrite`, `roleHeldAtOwner(at?)` | writing an integration's role; the role on the row held at its owner |
| `actorMayCreateTokenAtOwnerWithRole`, `tokenAdministering` | `db:Token`'s `create`; its `read` and `delete` |
| `chainedStandardActions`, `ownerActions(rels?)` | the standard chain; the owner fan-out over it |

`memberRoleWrite`, `memberRemoval` and `integrationRoleWrite` are rules that routes and controllers check, not named actions, so they cannot be granted as entitlements.

### ActionRule Types

| Rule | Meaning | Example |
|------|---------|---------|
| `string` | another action on the same record | `manage: 'own'` |
| `{ rel, action }` | the action on a related record (dot-paths walk further) | `{ rel: 'organization', action: 'own' }` |
| `{ rule: Condition }` | a json-rules condition over the record and the supplied `actor:` rows | `{ rule: { field: 'role', operator: 'in', value: ['owner'] } }` |
| `{ rel, arrayOperator: 'any', condition }` | some item of a declared list passes `condition`, judged on the item ([Crossing a List](#crossing-a-list-down)) | `{ rel: 'participants', arrayOperator: 'any', condition: { rel: 'user', action: 'operate' } }` |
| `{ any: ActionRule[] }` | at least one passes | `{ any: [{ rel: 'user', action: 'read' }, 'read'] }` |
| `{ all: ActionRule[] }` | all pass | `{ all: [actorIsUser, 'own'] }` |
| `null` | only a held grant passes | `own: null` |

Acting on your own record is a walk to your own user: `{ rel: 'user', action: 'operate' }` passes when the record's `user` is a user the credential holds `operate` on. `operate` on a user stays inside that user's own tenancy (the user's own tokens, integrations and records). Reaching into another tenancy through the user needs `manage` on them: being one of their members (`operate` and `leave` on a member row) and resolving an inquiry addressed to them. So a member-role token on U1 handles U1's own things but neither acts as U1's members, leaves an organization nor accepts an invite; an admin- or owner-role token on U1, a full one, and U1 do (`memberRow.test.ts`, `principals.test.ts`, `memberRemoval.test.ts`). The record must arrive with `user` hydrated; a bare foreign key is denied, never guessed (`principals.test.ts`).

### How It Works

1. **Same-resource delegation**: `manage: 'own'` means "to manage, check if you own".
2. **Relation delegation**: `own: { rel: 'organization', action: 'own' }` means "to own a space, own its organization".
3. **Dot-path traversal**: `{ rel: 'sourceSpace.organization', action: 'own' }` walks `inquiry.sourceSpace` and then its `organization`, and asks `own` only there.
4. **Entitlements**: consulted at a record only after the table and the schema rule miss.
5. **Cycle detection** stops a rule that comes back to itself.

### Crossing a List (`down`)

A `{ rel, action }` walk goes up: from a record to a parent it holds the key of. Some rules turn on a child row instead, and the record holds no key to it:

- **Membership.** You may post in a conversation when you are one of its participants.
- **A junction table.** A resource is attached to many projects, and whoever reads one of those projects reads the resource. The role or entitlement stays on the project.

The list arm says "some item passes": `{ rel: '<list field>', arrayOperator: 'any', condition }`, where `condition` is an ActionRule judged on each item as the item's own resource. `any` is the only operator; the others hold on an empty list or count rows, and the library refuses them.

The list is declared on the Prisma field, and the declaration is the load plan:

```prisma
model Resource {
  /// @permissions(down: [project.organization])
  projects ProjectResource[]
}
```

```ts
'db:resource': {
  actions: {
    read: { rel: 'projects', arrayOperator: 'any', condition: { rel: 'project', action: 'read' } },
  },
},
```

- **`down` is a list of dotted to-one paths from an item**, each leaf by its full path (`[a.b, a.c]`). `down: []` loads the items alone.
- **What loads.** Wherever the model is hydrated, the hydrator makes one `loadMany` read of the items, then loads only the declared paths under each. Nothing else loads from an item, so hydration goes one jump down and never back up into the record it came from. Any other to-one relation on an item ends empty.
- **The declaration carries what the rule walks.** Every relation the `condition` walks, followed through the actions it lands on, must be inside a declared path. Above, `project.read` walks on to the organization, so the path is `project.organization`. A shorter declaration is a `validateSchemaMap` error and the check refuses the schema on first use.
- **One jump.** A list arm under an item denies. A list that is not declared is never crossed.
- **Never on a stand-in.** A record that does not exist yet has no list, so a grant that rests on a list is anchored where a real list is (the record itself, or one below it), not above.
- **Wiring.** `packages/db/src/hydrate/hydrate.ts` wires `makeHydrator({ loadMany })` directly to `fetchCachedRecordsWithTargetEntitlements` (reading not-deleted rows through `fetchManyThroughCache` with `@permissions(down)` lists included). `Artifact.artifactEffectivePermissions` is the first declared `down` list.

When the record holds the key itself, use a plain `rel`. The library README (`@inixiative/permissions`, "Crossing a list") has the full rules.

### Placing a Field on a Stand-In (`place`)

A grant is checked on a stand-in record before the real one exists. A rule that reads a type field one level down (`resource.kind`) finds it unknown there. Mark the scalar `/// @permissions(place: true)` and a grant whose `where` states `<path>.<field> equals <literal>` builds the stand-in with that value. The condition stays on the row, so it is still judged on the real record at read. Allowed on String, Int, Boolean and enum fields; never on an id, a relation key, a discriminator or a relation. Use it instead of copying the field onto the root model.

`@permissions(...)` takes three keys (`hydrate: false`, `down`, `place`) and is read strictly: a typo throws on first use of the map.

### Dot-path vs. Single-hop Delegation

```typescript
// Single-hop: own on the space, which its organization's own also gives.
// A space owner or an organization owner passes.
{ rel: 'sourceSpace', action: 'own' }

// Dot-path: own on the organization itself. Only an organization owner passes.
{ rel: 'sourceSpace.organization', action: 'own' }
```

In the inquiry schema, `updateSpace` uses single-hop and `transferSpace` uses the dot-path.

### Inquiry permissions

`db:Inquiry` is the `inquiryResourcePermission` object `inquiryResourcePermission.ts` builds from `INQUIRY_TYPES`; the schema imports it like any other resource. Each inquiry type declares, in `INQUIRY_TYPES` (`inquiryTypes.ts`), the party models that may stand on each side and the level each needs: `send` for a source, `resolve` for a target. A level is an action of that party model's own resource; `inquiryResourcePermission.test.ts` walks every send, resolve and read rule and fails when a relation, action or field it names, in a plain action or inside a rule-form level, does not exist. A level can instead be a plain rebac rule in the schema's own vocabulary, used as written, for a case one action cannot say: `transferSpace` is `{ rel: 'sourceSpace.organization', action: 'own' }`, and an invite picks `own` or `manage` with `any`/`all` over its role.

- **`read`** is party-wide, whatever the type, each party on its own ownership channel (`INQUIRY_READ_LEVELS`): a person reads the sides that name them (`read` on that user): what belongs to a member, or chains through one, is the member's and never the organization's; `manage` on an organization reads the sides on the organization alone (the side is the organization, or its space and user keys are empty), which includes its own integrations, tokens and projects; an entitlement over what the organization received is granted on the first form (`targetModel equals 'Organization'`), since a rule resting on empty keys is not grantable over many records; `manage` on a space reads the sides on the space with no user. Why: an inquiry carries its delegates' owner keys, so the organization is on every row beneath it; a member's own integration stays the member's and a space's inquiries the space's (Aron, 2026-11-16). See [INQUIRIES.md](INQUIRIES.md#permissions-rebac).
- **`send`** and **`resolve`** are one branch per type, each gated on the type and on the party model, asking the declared action on the relation named for the side and model (`sourceOrganization`, `targetUser`).
- A platform (`admin`) party has no relation, so only a superadmin acts for it.

The API reads the same declarations to check that a create's parties are ones the type accepts (`validateInquiryTypeAcceptsSourceAndTargetModels`).

---

## Owner-Polymorphic Models

Models with nullable foreign keys to several owners (Contact, WebhookSubscription, Segment, Flow) use `ownerActions()`:

```typescript
'db:WebhookSubscription': { actions: { ...ownerActions(), create: 'operate' } },
'db:Flow': { actions: { ...ownerActions(['user']), create: 'operate' } },
```

For each standard action the helper asks the same action of `user`, `organization` and `space`, chained. Only the populated relation is hydrated, so the others fail and the rule follows the actual owner. Integrations and tokens are owner-polymorphic too but follow their own owner-kind rules ([Integrations and Tokens by Owner Kind](#integrations-and-tokens-by-owner-kind)).

`ownerActions()` reads the `user`, `organization` and `space` relations, so it can't tell a member's row from its tenant's: an OrganizationUser-owned row carries `organizationId` too, and `manage` on the organization would reach it. A model owned by any of the five owner kinds (User, OrganizationUser, Organization, Space, SpaceUser) keys its rules on `ownerModel` ([Integrations](#integrations)): an organization's admin manages its organization's rows but can't reach a member's own; the organization's owner can read and delete a member's row, not change it; only the member manages it.

`db:Project` layers `readAccess` (`ReadAccess`: `public | tenant | private`, default `private`) and `operateAccess` (`OperateAccess`: `tenant | private`, default `private`) on top of `omit(integrationAdministering, 'delegateFull')`. See [Record Access](#record-access) below.

---

## Record Access

Beside role rules, row `permissionRules`, and `tenantPermissionRules`, access-bearing models such as `Project` carry two independent enums (`packages/db/prisma/schema/access.prisma`), both defaulting to `private`:

- **`readAccess` (`ReadAccess`: `private | tenant | public`):**
  - **`private` (default):** Closed to regular org/space members. On `Organization`/`Space` records, only tenant admins/owners (`manage`) hold access; on `OrganizationUser`/`SpaceUser` records, only the member (`operate` → `manage`) and tenant `owner` (`own` → `read`/`delete`, not `admin`); on `User` records, only the user.
  - **`tenant`:** Opens `read` to anyone with `read` on the owning tenant via `ownerTenant('read')` (`Organization`/`OrganizationUser` → `organization:read`, `Space`/`SpaceUser` → `space:read`). Refused (`422`) on `User`-owned rows, which have no tenant.
  - **`public`:** Strictly `read`-only for any caller (including unauthenticated requests and tokens/bots). Never grants `operate`.
- **`operateAccess` (`OperateAccess`: `private | tenant`):**
  - **`private` (default):** Only `manage` (or explicit grants / `User` owner) can `operate`.
  - **`tenant`:** Opens `operate` (and by implication `read`) to anyone with `operate` on the owning tenant via `ownerTenant('operate')` (`member`+ on the org or space, never `viewer` and never `manage`/`delete`). Independent of `readAccess`: e.g. `readAccess: 'public', operateAccess: 'private'` is a public read-only showcase; `readAccess: 'private', operateAccess: 'tenant'` is member-only (hidden from viewers); `readAccess: 'tenant', operateAccess: 'tenant'` is a team workspace. Refused (`422`) on `User`-owned rows.

Owner list routes (`/me/projects`, `/user/:id/projects`, `/organization/:id/projects`, `/space/:id/projects`, `/organizationUser/:id/projects`, `/spaceUser/:id/projects`) use `fetchSubmodelAccessWhere(c)` with plain `paginate(...)` to reflect `readAccess`, `operateAccess`, and verified direct entitlements in SQL (returning `200 []` when a caller has no accessible rows).

### Why `validateEntitlementGrants` strips access fields (`withoutAccessFields`)

An `Entitlement` anchored at a record (e.g. `sourceModel: 'Project'`, `sourceId: P.id`, no `where`) is evaluated at runtime against the holder's backing owner permissions (`organizationOwnerPermissions` / `spaceOwnerPermissions`, which hold `owner` role), not the admin who wrote the row.

Because `readAccess` and `operateAccess` are mutable, leaving their live values on the hydrated anchor during `canGrantEntitlement` would allow privilege escalation:

1. A member temporarily flips their `OrganizationUser` project `P` to `readAccess: 'tenant'` or `operateAccess: 'tenant'` (or a `Space` project is briefly `readAccess: 'public'`).
2. An org admin (who cannot read or operate `P` when `private`) grants themselves a self-anchored `db:Project` entitlement on `P` with no `where`. If `anchor` carried the live access fields, `canGrantEntitlement` would pass.
3. When the owner flips `P` back to `private`, the stored entitlement would still hold forever because its backing `organizationOwnerPermissions` holds `organizationUser:own` even on `private` rows.

`withoutAccessFields` in `apps/api/src/lib/permissions/validateEntitlementGrants.ts` recursively omits `readAccess`, `operateAccess`, `effectiveReadAccess`, and `effectiveOperateAccess` from the hydrated anchor record before calling `pseudoRecordsOfEntitlement` / `canGrantEntitlement`. Anchor-level grants therefore succeed only when the writer holds the action independent of record access (e.g. org admin on an `Organization` project, member on their own project, or org owner), while parent-anchored entitlements that explicitly pin `where: { readAccess: 'tenant' }` remain enforced live by `entry.where`.

---

## Row-Level Overrides

Some resources need per-row sharing on top of the schema rule, for example one contact readable by anyone without changing the rule for every contact. The pattern is a `permissionRules: Json?` column that `check()` merges additively with the schema rule.

### Schema

```prisma
model Contact {
  // ...
  permissionRules Json?  // Record<Action, ActionRule> | null
}
```

### How `check()` merges

Inside the library's rebac check (`makeRebacCheck` in `@inixiative/permissions`, bound by `packages/permissions/src/rebac/check.ts`), when resolving an action by name:

```typescript
const schemaRule  = schema[model]?.actions[actionOrRule] ?? null;
const rowRule     = record.permissionRules?.[actionOrRule];
const tenantRules = /* each tenant up the owner chain: tenantPermissionRules[model][actionOrRule] */;
const merged: ActionRule = { any: [schemaRule, rowRule, ...tenantRules] };
return check(permix, schema, model, record, merged, visited);
```

A rule that is absent is left out. [Tenant rules](#tenant-rules) come in through the same merge.

**Additive only.** Row rules grant additional paths and never restrict; the schema rule is the floor. `read: { all: [] }` opens the row to any authenticated requester; `read: null` does not take `read` from the owner.

### Boundary validation

Route schemas validate the shape before it lands in the database. Use `buildPermissionRulesSchema(model, pick?)` from `@template/permissions/rebac/permissionRulesSchema`; it derives the valid action keys from `schemaMap[model].actions`:

```typescript
// apps/api/src/modules/contact/schemas/contactSchemas.ts
export const contactCreateBodySchema = ContactScalarInputSchema.omit({ ... }).extend({
  permissionRules: buildPermissionRulesSchema('contact', ['read']),
});
```

The schema validates the `ActionRule` envelope and passes the inner json-rules `Condition` through; `check()` validates it when the rule fires.

### When to use it

Use it for opt-in sharing of individual records (sharing a contact, publishing an asset), with a narrow set of overridable actions, typically `read` only. If every row of one tenant needs the same override, it belongs in that tenant's [`tenantPermissionRules`](#tenant-rules). If every row everywhere needs it, it belongs in the schema rule.

---

## Tenant Rules

The schema is code, and every tenant gets the same one. A tenant can add its own ways to qualify for an action, stored as data: `tenantPermissionRules` on `User`, `Organization` and `Space`. It is the tenant's own extension of the schema for the records under it.

**It only widens.** `check()` ORs a tenant's rule with the schema rule, so a tenant can open an action and can never make one stricter. It cannot add an action either: the keys are the resources and actions the schema already has.

**It is not an entitlement.** An entitlement gives one named holder an action. A tenant rule changes what the schema accepts, for anyone who matches it.

### Shape

```prisma
model Organization {
  // ...
  tenantPermissionRules Json?  // Record<Resource, Record<Action, ActionRule>> | null
}
```

```json
{ "db:Contact": { "read": true } }
```

Every contact under this organization is now readable by anyone signed in. A rule can be any `ActionRule`: `true`, a relation walk, a json-rules condition on the record and on who is acting, or `any` / `all` of those. Per resource it is the same shape as a row's `permissionRules`.

### Which tenants a record reads

`tenantRowsAbove(record)` (`@template/db`) names them from the hydrated record: its space, then the organization (its own, or the space's). So an organization's rule reaches the records of its spaces, and a space's rule reaches only that space. The id columns say who holds the record: one with `organizationId` or `spaceId` set whose tenant row did not load (a deleted organization) reads no rules, and never falls to its user's.

**A user's rules reach only what no organization or space holds.** A member row, and a project, token or integration a member row owns, carry `userId` too. They belong to the organization, so they read its rules and never the member's personal ones. Otherwise a member could open what they hold for an organization to people outside it.

`tenantPermissionRulesAbove` (`packages/permissions/src/rebac/tenantPermissionRules.ts`) reads each of those rows' rules for the record's resource and hands them, cut to what that tenant's lens shows, to the library as `additionalRules`. The library ORs them in, in the [one merge](#how-check-merges) a row rule uses, for every record a check reaches. The library knows nothing about tenants.

A stored rule that is refused throws: something has gone wrong and the owner has to fix it. `storedPermissionRules` (`packages/permissions/src/rebac/storedPermissionRules.ts`) is what every engine entry is given as `additionalRules`. As it reads a record's own `permissionRules` and each tenant's rules, it checks them with the library's own `validateActionRule` (shape, positive, no loop back to its own action, no read the record does not have) and throws `StoredPermissionRuleRefusedError` before the check runs. The API answers 409, saying an owner sets the rules again (`setTenantPermissionRules`: saving says what is wrong, null clears them), and logs the reason instead of showing it to a caller who may be anyone. Saving validates with the same function, so this takes a rule stored another way, or a schema change that removes what a stored rule reads.

**A two-sided record reads the tenant on each side.** A record with named sides (an inquiry's `source` and `target`; every polymorphic axis but the owner, from the registry) has no plain owner, so `tenantRowsOnSides` names the party on each side when it is itself a user, an organization or a space, with the relation that reaches it (`targetOrganization`), and a space's organization above it: an organization's rule reaches what its spaces received or sent, as it reaches their records. A side that is a member, or a token, integration or project, names no tenant: what is addressed to a member is the member's. A tenant's rule for such a record holds a check on one of that tenant's own sides: `{ rel: 'targetOrganization', action: 'read' }` asking `read`, `operate`, `manage` or `own`, alone or in the rule's own `all` beside whatever else it asks (`sideCheckHeldBy`). It applies on the side it names, so a rule for what the tenant received does nothing on what it sent. So a tenant opens such a record only to people who already hold a role's action on that tenant. `true`, a bare condition, an `any`, a check on the other party's side, or an action anyone holds (`create` on an organization) is refused when saved (422) and, if stored another way, throws as above. If an organization has opened `read` on its spaces to everyone, a space's side rule asking `read` on the space reaches everyone too: each rule is its owner's.

### Writing it

Only the tenant's owner writes it, through one route per tenant, gated on `own`:

- `POST /organization/{id}/setTenantPermissionRules`
- `POST /space/{id}/setTenantPermissionRules`
- `POST /me/setTenantPermissionRules`

The body is `{ tenantPermissionRules }`; `null` clears it. `tenantPermissionRulesSchema(tenantModel)` refuses what the tenant's lens hides ([What a tenant may extend](#what-a-tenant-may-extend)), then validates each resource's rules with `buildPermissionRulesSchema`, the builder a row's `permissionRules` uses: an unknown resource, an unknown action, a rule that is not positive or one that loops back to its own action is a 422.

### Limits to know

- **Lists are authorised once, on a stand-in record** that carries the owner keys and no other column. A rule with no condition on the record opens the list as well as each record. A rule with a condition on the record (`label equals 'public'`) opens the single records that match and leaves the list at 403: the list is not filtered row by row.
- **A null comparison in a rule would open a whole list**, because it holds on the stand-in. The library refuses one in a stored rule from the release that carries the actor model (`permissions` #38). Tenant rules must not ship on a build without it.
- **The frontend does not see tenant rules.** `canActOnRecordIfPresent` checks the record the API returned, which does not carry its tenant rows. The UI can hide an action the API allows.
- **The rules are part of the tenant row.** Whoever can read an organization, space or user row reads its `tenantPermissionRules`.
- **Two stored rules that delegate to each other are both dropped.**

### What a tenant may extend

`tenantPermissionRulesLens(tenantModel)` (`packages/permissions/src/rebac/tenantPermissionRulesLens.ts`) says it, as a json-rules lens over the schema itself: the schema is read as a field map (a resource is a model, an action a column), and the lens turns on the resources and shows the actions a tenant of that kind may extend. `tenantPermissionRulesSchema(tenantModel)` walks every `resource.action` in a body with `walkLensPath` and refuses one the lens hides (422). Why a lens: an app narrows it with the functions it already has (`picks`, `omits`, a layer on top), and layers only get darker.

The default lens:

- **Product records**, from a short list in that file (`resourcesATenantMayExtend`: contacts and segments; an app adds its own below the template line). Why a list: a resource added later is closed until someone turns it on.
- **Reading an inquiry**, through the tenant's own side: `{ "db:Inquiry": { "read": { "rel": "targetOrganization", "action": "read" } } }` lets whoever reads the organization read what was addressed to the organization or to one of its spaces (reading otherwise takes `manage`), one inquiry at a time: the received and sent lists still ask `manage`. Never `send` or `resolve`: no tenant rule makes someone able to answer.
- **An organization's spaces, to `read` or `operate` only.** An organization that wants its spaces open says so once: `{ "db:Space": { "read": { "rel": "organization", "action": "read" } } }` lets whoever reads the organization read every space (`true` would mean anyone signed in). `operate` makes them a member of each: they read its members and integrations and use its integrations.
- **Never `manage` on a space, and never the rest of the permission system's own**: a member row, a token, an integration, a sign-in provider, sending or resolving an inquiry. An action there is a gate on handing authority on. `manage` on a space is what minting its tokens, writing its members' roles, creating its integrations and resolving its inquiries ask, and rules are read at every row a check walks through, so a `manage` rule would open all of them through the space; a token minted that way would outlive the rule. `read` and `operate` mint no token, write no role and resolve no inquiry: minting a tenant's token takes `manage` ([Minting a Token](#minting-a-token)).
- **Only what the tenant can hold**, read off the tenant columns and the registry's sides (`modelsHeldUnderTenant`, beside `tenantRowsAbove`): a two-sided model counts for a tenant kind that can stand on one of its sides; a space names what has `spaceId`; an organization that and what has `organizationId`, so its tenancy and everything below it; a user what has `userId` and no organization or space is required to hold.
- **Never `own`**, on any resource.

**What a rule on a space reaches beyond the space row.** Everything that asks the space: `read` reads its member rows, its integrations and its webhook subscriptions (URLs included) as well as its records. `operate` also uses the space's integrations (their stored credentials) and creates or changes its webhook subscriptions, which keep delivering after the rule is cleared. Under `operate`, a member below it also creates integrations and projects on their own member row.

**A rule counts as something its reader holds when they grant.** The grant check reads tenant rules too, so whoever a rule covers can put that access on a holder as an entitlement. On a token or an integration it is live only: it stops when the rule is cleared. On a member row it outlasts the rule, because a member row's entitlements are backed by the tenant's owner.

Still open, on purpose: `manage` on a shown resource goes around a lock the schema sets (`"db:Contact": { "manage": true }` opens the login-mirror contact), and whoever a rule covers can hand that access to their own tokens as an entitlement. An app that wants less narrows the lens.

The lens applies twice: when the rules are written (a hidden resource or action is a 422), and when they are read (`tenantPermissionRulesAbove` cuts each tenant's stored rules to the actions its lens shows, so a rule stored before the lens narrowed widens nothing).

---

## Space Permissions

Spaces are sub-tenancies of their organization. A space has its own members (`SpaceUser`, with the same `Role` enum) and its own role grants; its `own` also comes from its organization's `own`.

```prisma
model SpaceUser {
  role            Role
  organizationId  String
  spaceId         String
  userId          String

  @@unique([organizationId, spaceId, userId])
}
```

1. A user is a member of the organization before being a member of one of its spaces.
2. The owner of O1 owns S1, and so owns SM1 and reads and deletes SM1's integrations and tokens.
3. An admin of O1 holds nothing at S1 without a member row there.
4. A token owned by S1 (`ownerModel: Space`) holds `own` on S1 capped at its role.

---

### 4b. Code entries

- **hydrate** `packages/db/src/hydrate/hydrate.ts#hydrate` export const hydrate = <T extends HydratedRecord>(
- **hydrateMany** `packages/db/src/hydrate/hydrate.ts#hydrateMany` export const hydrateMany = <T extends HydratedRecord>(
- **withoutAccessFields** `apps/api/src/lib/permissions/validateEntitlementGrants.ts#withoutAccessFields` why: access columns are mutable; an anchor-level grant must hold even if access later tightens to private.
- **scopedTenantPermissionRules** `packages/permissions/src/rebac/scopedTenantPermissionRules.ts#scopedTenantPermissionRules` Compile `(tenant, resource)` bindings into a declarative `@inixiative/permissions` `AdditionalRules` map where every accepted rule is wrapped in a tenant-scoping guard.
- **validateRecordOwnPermissionRules** `packages/permissions/src/rebac/storedPermissionRules.ts#validateRecordOwnPermissionRules` const validateRecordOwnPermissionRules = (
- **additionalRulesForHydratedRecord** `packages/permissions/src/rebac/storedPermissionRules.ts#additionalRulesForHydratedRecord` Walk a hydrated record graph along `schemaMap`'s relations to: 1. Bind every governing `User`/`Organization`/`Space` tenant (via `tenantRowsAbove` and `tenantRowsOnSides`) strictly to the `resource` each tenant governs, and compile them into a declarative `AdditionalRules` map. 2. Validate every visited row's own `permissionRules` alongside those compiled `additionalRules` (throwing `StoredPermissionRuleRefusedError` so the API returns HTTP 409 rather than 500).
- **resourcesATenantMayExtend** `packages/permissions/src/rebac/tenantPermissionRulesLens.ts#resourcesATenantMayExtend` The resources a tenant may extend, each with its narrowing: product records, never `own`, and reading or operating a space, and reading an inquiry. Never the rest of the permission system's own (a member row, a token, an integration, a sign-in provider), nor sending or resolving an inquiry: an action there is a gate on handing authority on, and a rule on it would open that gate.
- **tenantPermissionRulesLens** `packages/permissions/src/rebac/tenantPermissionRulesLens.ts#tenantPermissionRulesLens` What a tenant of this kind may extend: the listed resources it can hold.
- **actionsTenantMayExtend** `packages/permissions/src/rebac/tenantPermissionRulesLens.ts#actionsTenantMayExtend` The actions of a resource a tenant of this kind may extend, as its lens shows them.
- **makeAdmittedRecords** `packages/permissions/src/rebac/admittedRecords.ts#makeAdmittedRecords` export const makeAdmittedRecords = (
- **admittedRecords** `packages/permissions/src/rebac/admittedRecords.ts#admittedRecords` export const admittedRecords = makeAdmittedRecords(schemaMap);
- **makeAdmittedActors** `packages/permissions/src/rebac/admittedActors.ts#makeAdmittedActors` export const makeAdmittedActors = (schemaMapOfTheReflection: SchemaMap) => {
- **admittedActors** `packages/permissions/src/rebac/admittedActors.ts#admittedActors` export const admittedActors = makeAdmittedActors(schemaMap);

### 4b. Code entries

- **inquiryResourcePermission** `packages/permissions/src/rebac/inquiryResourcePermission.ts#inquiryResourcePermission` export const inquiryResourcePermission = inquiryResourcePermissionFromParties(INQUIRY_TYPES);

### 4a. Doc sections

- `docs/claude/PERMISSIONS.md`: Actions; Adding a Model; REBAC; Owner-Polymorphic Models; Record Access; Row-Level Overrides; Tenant Rules

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Actions

#### Actions

##### Every Action Is an Action on the Record

An action in the schema is something you do to the record it is defined on, never something the record does. `operate` on M1 means acting as M1; `manage` on I1 means administering I1; `delete` on a token means revoking it. What a delegate can reach elsewhere is not an action on the delegate: it is the delegate's permissions, installed when it signs in.

##### The Standard Chain

`read`, `operate`, `manage` and `own` are the standard actions. On a model that chains them, each one is implied by the one above it on the same record, so holding `own` is holding all four. `chainedStandardActions` builds this, and `ownerActions` uses it. Three kinds of model differ, each declared in `standardActionsChain.test.ts`:

- **Member rows** (`db:OrganizationUser`, `db:SpaceUser`): `manage` and `own` do not imply `operate`. Administering a member row is not being the member.
- **Integrations** and **projects** have no `own`; `read`, `operate` and `manage` chain.
- **Contacts** (`db:Contact`): `manage` also requires the contact's `source` not to be `userCreation`, so it does not chain past `manage`.

Actions outside the four (`create`, `delete`, `leave`, `delegateFull`, `send`, `resolve`, `user.redact`, ...) are not part of the chain; they delegate only where their rule says so.

##### Actions on Their Own Models

Every action lives on the model it acts on; a dotted action is named after its model (`packages/permissions/src/rebac/principals.test.ts`):

```typescript
// packages/permissions/src/client.ts
export const OrganizationAction = { ...StandardAction, create: 'create', delete: 'delete' };
export const UserAction = { ...StandardAction, redactUser: 'user.redact', rotateUserJwts: 'user.rotateJwts', changePassword: 'user.changePassword', manageTwoFactor: 'user.manageTwoFactor' };
export const TokenAction = { create: 'create', delete: 'delete', manage: 'manage' };
```

Creating checks `create` on a pseudo record of the model being created (`makeController` runs `validateDeferredCreatePermission` post-validation for routes declaring top-level `permission: 'create'` or `submodelPermission: 'create'`).

##### Person-Only Actions

Some actions are for a person, not a token: minting and updating a token (`create` on `db:Token`), deleting an organization, `user.redact`, `user.rotateJwts`, `user.changePassword`, `user.manageTwoFactor`, and `delegateFull` on every model that has it. Their rules include `actorIsUser` (`actor:Acting.model equals User`). Creating an organization takes a user behind the actor: `actorIsUser` or `actorIsDelegateOfUser` (a token owned by a user). A token holding `own` still cannot take a person-only action, and because the grant check runs with no actor, a person-only action can never be granted as an entitlement.

**Why `RouteArgs.forbid` stays outside the permission schema:**

| Mechanism | Lives in | Enforced on regular API tokens? | Enforced on superadmin? | Use when… |
|---|---|---|---|---|
| `actorIsUser` rule | ReBAC schema (`packages/permissions/src/rebac/schema.ts`) | Yes (`403`) | **No** (superadmin passes every ReBAC check on any credential) | An action is normally person-only, but superadmin authority may still exercise it on any credential |
| `RouteArgs.forbid` (`tokens`, `jwt`, `spoof`, `batch`) | Route template (`apps/api/src/middleware/auth/forbidAuthMiddleware.ts`) | Yes (`403` / `400`, accumulated in `details`, published as `x-forbid-*` in OpenAPI) | **Yes** (cannot be bypassed by superadmin) | A transport or credential boundary must hold universally (2FA management, password changes, JWT rotation, account redaction, unbatchable routes) |

See [AUTH.md](./AUTH.md#two-factor-authentication-passkey--totp).

##### The Actor

The table says what a principal holds. The actor says only who is acting: `permix.setActor(actorFromRecordOmittingSensitiveFields(model, record))` (`packages/permissions/src/actorFromRecordOmittingSensitiveFields.ts`) gives `{ model, record }`, with `model` `User` for a JWT or spoof and `Token` for any API token, and `record` the row's columns with its sensitive fields omitted. The check hands its rows to every rule as the `actor` field map (`packages/db/src/schemaMap.ts`), which is supplied: the schema map declares a bridge with no join from every model of `db` to each actor model, so a rule on any record reads them and their rows are given with the check, never loaded. `actor:Acting.model` says which kind is acting, and `actor:User` or `actor:Token` is that kind's row. A token request gives no `actor:User` row, so a rule on one never passes for a token. Actor rules gate person-only actions and say which kind of party a [transition](#transitions) allows (`actingAsAPerson`, `actingAsTheRecordsIntegration`); who is related to what is decided by walking relations. With nobody acting, an actor rule denies and the table still answers everything else.

---

##### Transitions

Some writes are legal only from one state to another, and only for some parties: a member's role, an integration resource's status, registering a resource that was removed. They are `@inixiative/transitions` actions (`packages/permissions/src/transitions/`, keyed by the same `db:<model>` resources as the rebac schema). A transition's `from` side is checked against the row as it is, its `to` side against the row with the change merged; each side has a predicate (is this move legal) and a permission (an `ActionRule`, as anywhere in the schema).

`assertTransition(permix, model, action, record, changes)` (`apps/api/src/lib/permissions/assertTransition.ts`) hydrates the row, runs `checkTransition` and evaluates each permission with template's own `check` (`packages/permissions/src/rebac/check.ts`, which supplies the actor rows). It throws 403 when a path's predicates held and only its permission failed, and 409 when no path's state allows the change. The library's own permissions adapter is not used: it evaluates with a permix that holds nothing, so a `{ rel }` walk through the caller's grants never passes.

Paths are written out as plain rules, one per legal move, from `deleted` and `notDeleted` in `@template/shared/rules` (`packages/shared/src/rules/conditions.ts`, on `deletedAt`) and the transition helpers in `packages/permissions/src/transitions/utils.ts`: `creating` and `updating` (the row has no id yet, or has one), and `fieldIs(field, value)`.

Deleted rows, the convention: every path's `to` includes `notDeleted`, so no transition leaves a row deleted or acts on one it does not bring back. A path that may start from a deleted row says so in its `from` (or leaves `deletedAt` open); one that must start from a not-deleted row puts `notDeleted` in its `from`. Only a write whose changes clear `deletedAt` (a revive through upsert) can pass a path from a deleted row. Not yet settled (Aron, 2026-11-23): whether every transition should be checked this way, and so whether `assertTransition` should always load the row with deleted rows included; today only `register` does, through its caller's `withDeleted` lookup.

Integration resource status (`changeStatus`; `PATCH /integrationResource/:id`). A person is a user, or a token owned by anything but an integration (`actingAsAPerson`); the resource's own integration is a token owned by an integration whose `integrationId` is the resource's (`actingAsTheRecordsIntegration`). Both need `manage` on the resource as well.

| From → to | A person | The resource's own integration |
|---|---|---|
| unchanged | yes | yes |
| tracked → untracked, untracked → tracked, missing → untracked | yes | no |
| tracked → missing, missing → tracked | no | yes |

Aron, 2026-11-22: "integration resources should be able to move missing to tracked, but should not be able to touch untracked." A token of a different integration fails even when granted `manage` on this one.

Registering (`register`; `POST /integration/:id/integrationResources`) takes only (`validateIntegrationResource`, 422 otherwise) a kind, identifier and metadata the integration's provider declares in the `@inixiative/integrations` catalog (an integration with no provider takes none), and is a new key created tracked (`create`) plus the same paths as `changeStatus`: a not-deleted row may make any move above, and a removed row any move except staying untracked (that path's `from` holds `notDeleted`). So a removed untracked resource comes back only when a person registers it with `status: 'tracked'`; otherwise the answer is 409 (Aron, 2026-11-22: "You have to track it to revive it"), and an integration re-registering its resources never undoes a person's untrack.

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Adding a Model

#### Adding a Model

1. **Schema entry.** Add `db:<model>` to `schemaMap.permissions` with its actions. A model owned through `user`/`organization`/`space` relations uses `ownerActions()` (or `ownerActions(['user'])` for a subset); a child of another model walks to its parent (`db:SegmentMember` asks the same action of its `segment`). An action may also hold a condition on the record itself: `db:ProjectIntegrationResource` `create` is `all` of `manage` on the project, `operate` on the resource, and `{ rule: { field: 'integrationResource.status', operator: 'in', value: ['tracked', 'missing'] } }`, so an untracked resource cannot be linked. Build the four standard actions with `chainedStandardActions` so each implies the one below.
2. **Every action is on the record.** Name what a caller does to this model (`create`, `delete`, `send`), never what the model does elsewhere. A create rule goes on the created model and is checked on a pseudo record.
3. **Person-only acts** add `actorIsUser` to their rule. Never use the actor to decide relationships.
4. **Declare deviations.** If the model does not chain all four standard actions, list exactly which links it misses in `notStandard` in `standardActionsChain.test.ts`.
5. **Hydration.** The check walks hydrated to-one relations, and a list only where it is declared ([Crossing a List](#crossing-a-list-down)). `hydrate` (`packages/db/src/hydrate/hydrate.ts`) loads every foreign-key relation of the model, recursively and not-deleted rows only, so a new relation is reachable once the Prisma schema has it.
6. **Routes.** A route on the record declares its action with `permission: action`; a create or collection under an owner declares `submodelPermission: action`. The route template runs the check ([API_ROUTES.md](API_ROUTES.md#authorization)) — in middleware for reads/mutations on loaded records, and post-validation in `makeController` for deferred create routes (`permission: 'create'` and `submodelPermission: 'create'`). Checks beyond `create` that depend on service state (transitions, role grants, inquiry targets) stay in the controller or service with the same `check`.
7. **Tests first**, in the situations' own sentences, including attempts to get around the rule (another member's row, a token actor, a lower role, another tenant). Factories only.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § REBAC

#### REBAC

##### Schema

The schema is `schemaMap` in `packages/permissions/src/rebac/schema.ts`, keyed by resource (`db:User`, `db:Organization`, `db:Token`, ...), each with its `actions`. Rules shared across models are named helpers in `rebacSchemaRules.ts`:

| Helper | What it says |
|---|---|
| `actorMayPerformActionOnOwner(action, at?, owners?)` | the action on whichever owner `ownerModel` names |
| `ownerModelIsOneOf(owners, at?)` | the record's `ownerModel` is one of these |
| `actorManagesRecordUser(at?)` | `manage` on the record's `user` |
| `memberRowActions(tenant)` | a member row's actions |
| `memberRoleWrite(tenant)` | writing a member's role; the rule behind a member row's `changeEntitlements` and part of its `delete` |
| `integrationAdministering`, `integrationAccess` | `db:Integration`'s `create`, `manage`, `delete`, `delegateFull`; its `operate` and `read` |
| `ownerTenant(action, at?)`, `ownerPrivateReadBranches(at?)` | tenant `read`/`operate` (`Organization`, `Space`, `OrganizationUser`, `SpaceUser` via `${at}organization` / `${at}space`) and private-owner `read` branches, shared by `readAccess`/`operateAccess` rules (e.g. `db:Project`, `db:Artifact`) |
| `integrationRoleWrite`, `roleHeldAtOwner(at?)` | writing an integration's role; the role on the row held at its owner |
| `actorMayCreateTokenAtOwnerWithRole`, `tokenAdministering` | `db:Token`'s `create`; its `manage`, which `read` and `delete` include |
| `chainedStandardActions`, `ownerActions(rels?)` | the standard chain; the owner fan-out over it |
| `partyActions(resource, axes)` | the same fan-out for a record between several equal parties: whoever may do it to any one party may do it to the record. Name the axes, since a side is not always a party (an inquiry's source and target hold different rights; an entitlement's are not parties) |

`integrationRoleWrite` is a rule a validator checks, not a named action, so it cannot be granted as an entitlement. A member row's `changeEntitlements` and `delete` are named, so whoever holds one on a member, by role or by an entitlement on that member, may grant it there. Granting one across a tenant needs a `where` that names the members' role, and the writer must hold that role there: an admin may grant it over the members, never over the owners, and a grant naming no role is refused (`memberEntitlementActions.test.ts`).

##### ActionRule Types

| Rule | Meaning | Example |
|------|---------|---------|
| `string` | another action on the same record | `manage: 'own'` |
| `{ rel, action }` | the action on a related record (dot-paths walk further) | `{ rel: 'organization', action: 'own' }` |
| `{ rule: Condition }` | a json-rules condition over the record and the supplied `actor:` rows | `{ rule: { field: 'role', operator: 'in', value: ['owner'] } }` |
| `{ rel, arrayOperator: 'any', condition }` | some item of a declared list passes `condition`, judged on the item ([Crossing a List](#crossing-a-list-down)) | `{ rel: 'participants', arrayOperator: 'any', condition: { rel: 'user', action: 'operate' } }` |
| `{ any: ActionRule[] }` | at least one passes | `{ any: [{ rel: 'user', action: 'read' }, 'read'] }` |
| `{ all: ActionRule[] }` | all pass | `{ all: [actorIsUser, 'own'] }` |
| `null` | only a held grant passes | `own: null` |

Acting on your own record is a walk to your own user: `{ rel: 'user', action: 'operate' }` passes when the record's `user` is a user the credential holds `operate` on. `operate` on a user stays inside that user's own tenancy (the user's own tokens, integrations and records). Reaching into another tenancy through the user needs `manage` on them: being one of their members (`operate` and `leave` on a member row) and resolving an inquiry addressed to them. So a member-role token on U1 handles U1's own things but neither acts as U1's members, leaves an organization nor accepts an invite; an admin- or owner-role token on U1, a full one, and U1 do (`memberRow.test.ts`, `principals.test.ts`, `memberRemoval.test.ts`). The record must arrive with `user` hydrated; a bare foreign key is denied, never guessed (`principals.test.ts`).

##### How It Works

1. **Same-resource delegation**: `manage: 'own'` means "to manage, check if you own".
2. **Relation delegation**: `own: { rel: 'organization', action: 'own' }` means "to own a space, own its organization".
3. **Dot-path traversal**: `{ rel: 'sourceSpace.organization', action: 'own' }` walks `inquiry.sourceSpace` and then its `organization`, and asks `own` only there.
4. **Entitlements**: consulted at a record only after the table and the schema rule miss.
5. **Cycle detection** stops a rule that comes back to itself.

##### Crossing a List (`down`)

A `{ rel, action }` walk goes up: from a record to a parent it holds the key of. Some rules turn on a child row instead, and the record holds no key to it:

- **Membership.** You may post in a conversation when you are one of its participants.
- **A junction table.** A resource is attached to many projects, and whoever reads one of those projects reads the resource. The role or entitlement stays on the project.

The list arm says "some item passes": `{ rel: '<list field>', arrayOperator: 'any', condition }`, where `condition` is an ActionRule judged on each item as the item's own resource. `any` is the only operator; the others hold on an empty list or count rows, and the library refuses them.

The list is declared on the Prisma field, and the declaration is the load plan:

```prisma
model Resource {
  /// @permissions(down: [project.organization])
  projects ProjectResource[]
}
```

```ts
'db:resource': {
  actions: {
    read: { rel: 'projects', arrayOperator: 'any', condition: { rel: 'project', action: 'read' } },
  },
},
```

- **`down` is a list of dotted to-one paths from an item**, each leaf by its full path (`[a.b, a.c]`). `down: []` loads the items alone.
- **What loads.** Wherever the model is hydrated, the hydrator makes one `loadMany` read of the items, then loads only the declared paths under each. Nothing else loads from an item, so hydration goes one jump down and never back up into the record it came from. Any other to-one relation on an item ends empty.
- **The declaration carries what the rule walks.** Every relation the `condition` walks, followed through the actions it lands on, must be inside a declared path. Above, `project.read` walks on to the organization, so the path is `project.organization`. A shorter declaration is a `validateSchemaMap` error and the check refuses the schema on first use.
- **One jump.** A list arm under an item denies. A list that is not declared is never crossed.
- **Never on a stand-in.** A record that does not exist yet has no list, so a grant that rests on a list is anchored where a real list is (the record itself, or one below it), not above.
- **Wiring.** `packages/db/src/hydrate/hydrate.ts` wires `makeHydrator({ loadMany })` directly to `fetchCachedRecordsWithTargetEntitlements` (reading not-deleted rows through `fetchManyThroughCache` with `@permissions(down)` lists included). `Artifact.artifactEffectivePermissions` is the first declared `down` list.

When the record holds the key itself, use a plain `rel`. The library README (`@inixiative/permissions`, "Crossing a list") has the full rules.

##### Placing a Field on a Stand-In (`place`)

A grant is checked on a stand-in record before the real one exists. A rule that reads a type field one level down (`resource.kind`) finds it unknown there. Mark the scalar `/// @permissions(place: true)` and a grant whose `where` states `<path>.<field> equals <literal>` builds the stand-in with that value. The condition stays on the row, so it is still judged on the real record at read. Allowed on String, Int, Boolean and enum fields; never on an id, a relation key, a discriminator or a relation. Use it instead of copying the field onto the root model.

`@permissions(...)` takes three keys (`hydrate: false`, `down`, `place`) and is read strictly: a typo throws on first use of the map.

##### Dot-path vs. Single-hop Delegation

```typescript
// Single-hop: own on the space, which its organization's own also gives.
// A space owner or an organization owner passes.
{ rel: 'sourceSpace', action: 'own' }

// Dot-path: own on the organization itself. Only an organization owner passes.
{ rel: 'sourceSpace.organization', action: 'own' }
```

In the inquiry schema, `updateSpace` uses single-hop and `transferSpace` uses the dot-path.

##### Inquiry permissions

`db:Inquiry` is the `inquiryResourcePermission` object `inquiryResourcePermission.ts` builds from `INQUIRY_TYPES`; the schema imports it like any other resource. Each inquiry type declares, in `INQUIRY_TYPES` (`inquiryTypes.ts`), the party models that may stand on each side and the level each needs: `send` for a source, `resolve` for a target. A level is an action of that party model's own resource; `inquiryResourcePermission.test.ts` walks every send, resolve and read rule and fails when a relation, action or field it names, in a plain action or inside a rule-form level, does not exist. A level can instead be a plain rebac rule in the schema's own vocabulary, used as written, for a case one action cannot say: `transferSpace` is `{ rel: 'sourceSpace.organization', action: 'own' }`, and an invite picks `own` or `manage` with `any`/`all` over its role.

- **`read`** is party-wide, whatever the type, each party on its own ownership channel (`INQUIRY_READ_LEVELS`): a person reads the sides that name them (`read` on that user): what belongs to a member, or chains through one, is the member's and never the organization's; `manage` on an organization reads the sides on the organization alone (the side is the organization, or its space and user keys are empty), which includes its own integrations, tokens and projects; an entitlement over what the organization received is granted on the first form (`targetModel equals 'Organization'`), since a rule resting on empty keys is not grantable over many records; `manage` on a space reads the sides on the space with no user. Why: an inquiry carries its delegates' owner keys, so the organization is on every row beneath it; a member's own integration stays the member's and a space's inquiries the space's (Aron, 2026-11-16). See [INQUIRIES.md](INQUIRIES.md#permissions-rebac).
- **`send`** and **`resolve`** are one branch per type, each gated on the type and on the party model, asking the declared action on the relation named for the side and model (`sourceOrganization`, `targetUser`).
- A platform (`admin`) party has no relation, so only a superadmin acts for it.

The API reads the same declarations to check that a create's parties are ones the type accepts (`validateInquiryTypeAcceptsSourceAndTargetModels`).

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Owner-Polymorphic Models

#### Owner-Polymorphic Models

Models with nullable foreign keys to several owners (Contact, WebhookSubscription, Segment, Flow) use `ownerActions()`:

```typescript
'db:WebhookSubscription': { actions: { ...ownerActions(), create: 'operate' } },
'db:Flow': { actions: { ...ownerActions(['user']), create: 'operate' } },
```

For each standard action the helper asks the same action of `user`, `organization` and `space`, chained. Only the populated relation is hydrated, so the others fail and the rule follows the actual owner. Integrations and tokens are owner-polymorphic too but follow their own owner-kind rules ([Integrations and Tokens by Owner Kind](#integrations-and-tokens-by-owner-kind)).

`ownerActions()` reads the `user`, `organization` and `space` relations, so it can't tell a member's row from its tenant's: an OrganizationUser-owned row carries `organizationId` too, and `manage` on the organization would reach it. A model owned by any of the five owner kinds (User, OrganizationUser, Organization, Space, SpaceUser) keys its rules on `ownerModel` ([Integrations](#integrations)): an organization's admin manages its organization's rows but can't reach a member's own; the organization's owner can read and delete a member's row, not change it; only the member manages it.

`db:Project` layers `readAccess` (`ReadAccess`: `public | tenant | private`, default `private`) and `operateAccess` (`OperateAccess`: `tenant | private`, default `private`) on top of `omit(integrationAdministering, ['delegateFull'])`. See [Record Access](#record-access) below.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Record Access

#### Record Access

Beside role rules, row `permissionRules`, and `tenantPermissionRules`, access-bearing models such as `Project` carry two independent enums (`packages/db/prisma/schema/access.prisma`), both defaulting to `private`:

- **`readAccess` (`ReadAccess`: `private | tenant | public`):**
  - **`private` (default):** Closed to regular org/space members. On `Organization`/`Space` records, only tenant admins/owners (`manage`) hold access; on `OrganizationUser`/`SpaceUser` records, only the member (`operate` → `manage`) and tenant `owner` (`own` → `read`/`delete`, not `admin`); on `User` records, only the user.
  - **`tenant`:** Opens `read` to anyone with `read` on the owning tenant via `ownerTenant('read')` (`Organization`/`OrganizationUser` → `organization:read`, `Space`/`SpaceUser` → `space:read`). Refused (`422`) on `User`-owned rows, which have no tenant.
  - **`public`:** Strictly `read`-only for any caller (including unauthenticated requests and tokens/bots). Never grants `operate`.
- **`operateAccess` (`OperateAccess`: `private | tenant`):**
  - **`private` (default):** Only `manage` (or explicit grants / `User` owner) can `operate`.
  - **`tenant`:** Opens `operate` (and by implication `read`) to anyone with `operate` on the owning tenant via `ownerTenant('operate')` (`member`+ on the org or space, never `viewer` and never `manage`/`delete`). Independent of `readAccess`: e.g. `readAccess: 'public', operateAccess: 'private'` is a public read-only showcase; `readAccess: 'private', operateAccess: 'tenant'` is member-only (hidden from viewers); `readAccess: 'tenant', operateAccess: 'tenant'` is a team workspace. Refused (`422`) on `User`-owned rows.

Owner list routes (`/me/projects`, `/user/:id/projects`, `/organization/:id/projects`, `/space/:id/projects`, `/organizationUser/:id/projects`, `/spaceUser/:id/projects`) use `fetchSubmodelAdmittedRecordsWhere(c)` (`apps/api/src/lib/prisma/admittedRecordsWhere.ts`) with plain `paginate(...)` to reflect `readAccess`, `operateAccess`, entitlements, and tenant rules into Prisma SQL via `@inixiative/permissions` `makeRebacAdmittedRecords` + `@inixiative/json-rules` `toPrisma` + `executePrismaPlan` (returning `200 []` when a caller has no admitted rows).

##### Why `validateEntitlementGrants` strips access fields (`withoutAccessFields`)

An `Entitlement` anchored at a record (e.g. `sourceModel: 'Project'`, `sourceId: P.id`, no `where`) is evaluated at runtime against the holder's backing owner permissions (`organizationOwnerPermissions` / `spaceOwnerPermissions`, which hold `owner` role), not the admin who wrote the row.

Because `readAccess` and `operateAccess` are mutable, leaving their live values on the hydrated anchor during `canGrantEntitlement` would allow privilege escalation:

1. A member temporarily flips their `OrganizationUser` project `P` to `readAccess: 'tenant'` or `operateAccess: 'tenant'` (or a `Space` project is briefly `readAccess: 'public'`).
2. An org admin (who cannot read or operate `P` when `private`) grants themselves a self-anchored `db:Project` entitlement on `P` with no `where`. If `anchor` carried the live access fields, `canGrantEntitlement` would pass.
3. When the owner flips `P` back to `private`, the stored entitlement would still hold forever because its backing `organizationOwnerPermissions` holds `organizationUser:own` even on `private` rows.

`withoutAccessFields` in `apps/api/src/lib/permissions/validateEntitlementGrants.ts` recursively omits `readAccess`, `operateAccess`, `effectiveReadAccess`, and `effectiveOperateAccess` from the hydrated anchor record before calling `pseudoRecordsOfEntitlement` / `canGrantEntitlement`. Anchor-level grants therefore succeed only when the writer holds the action independent of record access (e.g. org admin on an `Organization` project, member on their own project, or org owner), while parent-anchored entitlements that explicitly pin `where: { readAccess: 'tenant' }` remain enforced live by `entry.where`.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Row-Level Overrides

#### Row-Level Overrides

Some resources need per-row sharing on top of the schema rule, for example one contact readable by anyone without changing the rule for every contact. The pattern is a `permissionRules: Json?` column that `check()` merges additively with the schema rule.

##### Schema

```prisma
model Contact {
  // ...
  permissionRules Json?  // Record<Action, ActionRule> | null
}
```

##### How `check()` merges

Inside the library's rebac check (`makeRebacCheck` in `@inixiative/permissions`, bound by `packages/permissions/src/rebac/check.ts`), when resolving an action by name:

```typescript
const schemaRule  = schema[model]?.actions[actionOrRule] ?? null;
const rowRule     = record.permissionRules?.[actionOrRule];
const tenantRules = /* each tenant up the owner chain: tenantPermissionRules[model][actionOrRule] */;
const merged: ActionRule = { any: [schemaRule, rowRule, ...tenantRules] };
return check(permix, schema, model, record, merged, visited);
```

A rule that is absent is left out. [Tenant rules](#tenant-rules) come in through the same merge.

**Additive only.** Row rules grant additional paths and never restrict; the schema rule is the floor. `read: { all: [] }` opens the row to any authenticated requester; `read: null` does not take `read` from the owner.

##### Boundary validation

Route schemas validate the shape before it lands in the database. Use `buildPermissionRulesSchema(model, pick?)` from `@template/permissions/rebac/permissionRulesSchema`; it derives the valid action keys from `schemaMap[model].actions`:

```typescript
// apps/api/src/modules/contact/schemas/contactSchemas.ts
export const contactCreateBodySchema = ContactScalarInputSchema.omit({ ... }).extend({
  permissionRules: buildPermissionRulesSchema('contact', ['read']),
});
```

The schema validates the `ActionRule` envelope and passes the inner json-rules `Condition` through; `check()` validates it when the rule fires.

##### When to use it

Use it for opt-in sharing of individual records (sharing a contact, publishing an asset), with a narrow set of overridable actions, typically `read` only. If every row of one tenant needs the same override, it belongs in that tenant's [`tenantPermissionRules`](#tenant-rules). If every row everywhere needs it, it belongs in the schema rule.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Tenant Rules

#### Tenant Rules

The schema is code, and every tenant gets the same one. A tenant can add its own ways to qualify for an action, stored as data: `tenantPermissionRules` on `User`, `Organization` and `Space`. It is the tenant's own extension of the schema for the records under it.

**It only widens.** `check()` ORs a tenant's rule with the schema rule, so a tenant can open an action and can never make one stricter. It cannot add an action either: the keys are the resources and actions the schema already has.

**It is not an entitlement.** An entitlement gives one named holder an action. A tenant rule changes what the schema accepts, for anyone who matches it.

##### Shape

```prisma
model Organization {
  // ...
  tenantPermissionRules Json?  // Record<Resource, Record<Action, ActionRule>> | null
}
```

```json
{ "db:Contact": { "read": true } }
```

Every contact under this organization is now readable by anyone signed in. A rule can be any `ActionRule`: `true`, a relation walk, a json-rules condition on the record and on who is acting, or `any` / `all` of those. Per resource it is the same shape as a row's `permissionRules`.

##### Which tenants a record reads

`tenantRowsAbove(record)` (`@template/db`) names them from the hydrated record: its space, then the organization (its own, or the space's). So an organization's rule reaches the records of its spaces, and a space's rule reaches only that space. The id columns say who holds the record: one with `organizationId` or `spaceId` set whose tenant row did not load (a deleted organization) reads no rules, and never falls to its user's.

**A user's rules reach only what no organization or space holds.** A member row, and a project, token or integration a member row owns, carry `userId` too. They are never governed by the member's personal user rules (and member-owned or integration-owned records stay isolated from organization/space tenant rules as well). Otherwise a member could open what they hold for an organization to people outside it.

`scopedTenantPermissionRules` (`packages/permissions/src/rebac/scopedTenantPermissionRules.ts`) compiles each `(tenant, resource)` binding into a declarative `@inixiative/permissions` `AdditionalRules` map, cut to what that tenant's lens shows and guarded to records belonging to (or on that side of) that specific tenant (`scopeRuleToTenant.ts`). The library ORs them in, in the [one merge](#how-check-merges) a row rule uses, across `check`, `canGrantEntitlement`, `admittedRecords`, and `admittedActors`. The library knows nothing about tenants.

A stored rule that is refused throws in single-record checks: something has gone wrong and the owner has to fix it. `additionalRulesForHydratedRecord` (`packages/permissions/src/rebac/storedPermissionRules.ts`) walks a hydrated record graph for `check`, `canGrantEntitlement`, and `admittedActors`, binds each governing tenant (`tenantRowsAbove` on non-member-owned rows and `tenantRowsOnSides` on sided rows) strictly to the resource it governs, compiles and validates those tenant rules and each visited row's own `permissionRules` with `validateActionRule` (shape, nothing that holds on a missing value, no loop back to its own action, no read the record does not have), and throws `StoredPermissionRuleRefusedError` before the check runs. The API answers 409, saying an owner sets the rules again (`setTenantPermissionRules`: saving says what is wrong, null clears them), and logs the reason instead of showing it to a caller who may be anyone. In query-level list reflection (`fetchAdmittedRecordsWhere`), invalid stored rules are quarantined (logged and treated as `false`) via `onInvalidStoredRule` / `onInvalidTenantPermissionRule` so one stale rule never breaks an entire collection query. Saving validates with the same function, so this takes a rule stored another way, or a schema change that removes what a stored rule reads.

**A two-sided record reads the tenant on each side.** A record with named sides (an inquiry's `source` and `target`; every polymorphic axis but the owner, from the registry) has no plain owner, so `tenantRowsOnSides` names the party on each side when it is itself a user, an organization or a space, with the relation that reaches it (`targetOrganization`), and a space's organization above it: an organization's rule reaches what its spaces received or sent, as it reaches their records. A side that is a member, or a token, integration or project, names no tenant: what is addressed to a member is the member's. A tenant's rule for such a record holds a check on one of that tenant's own sides: `{ rel: 'targetOrganization', action: 'read' }` asking `read`, `operate`, `manage` or `own`, alone or in the rule's own `all` beside whatever else it asks (`ownSideRelationsOf`). It applies on the side it names, so a rule for what the tenant received does nothing on what it sent. So a tenant opens such a record only to people who already hold a role's action on that tenant. `true`, a bare condition, an `any`, a check on the other party's side, or an action anyone holds (`create` on an organization) is refused when saved (422) and, if stored another way, throws as above. If an organization has opened `read` on its spaces to everyone, a space's side rule asking `read` on the space reaches everyone too: each rule is its owner's.

##### Writing it

Only the tenant's owner writes it, through one route per tenant, gated on `own`:

- `POST /organization/{id}/setTenantPermissionRules`
- `POST /space/{id}/setTenantPermissionRules`
- `POST /me/setTenantPermissionRules`

The body is `{ tenantPermissionRules }`; `null` clears it. `tenantPermissionRulesSchema(tenantModel)` refuses what the tenant's lens hides ([What a tenant may extend](#what-a-tenant-may-extend)), then validates each resource's rules with `buildPermissionRulesSchema`, the builder a row's `permissionRules` uses: an unknown resource, an unknown action, a rule that can hold on a missing value or one that loops back to its own action is a 422.

##### Limits to know

- **Lists are authorised once, on a stand-in record** that carries the owner keys and no other column. A rule with no condition on the record opens the list as well as each record. A rule with a condition on the record (`label equals 'public'`) opens the single records that match and leaves the list at 403: the list is not filtered row by row.
- **A null comparison in a rule would open a whole list**, because it holds on the stand-in. The library refuses one in a stored rule from the release that carries the actor model (`permissions` #38). Tenant rules must not ship on a build without it.
- **The frontend does not see tenant rules.** `canActOnRecordIfPresent` checks the record the API returned, which does not carry its tenant rows. The UI can hide an action the API allows.
- **The rules are part of the tenant row.** Whoever can read an organization, space or user row reads its `tenantPermissionRules`.
- **Two stored rules that delegate to each other are both dropped.**

##### What a tenant may extend

`tenantPermissionRulesLens(tenantModel)` (`packages/permissions/src/rebac/tenantPermissionRulesLens.ts`) says it, as a json-rules lens over the schema itself: the schema is read as a field map (a resource is a model, an action a column), and the lens turns on the resources and shows the actions a tenant of that kind may extend. `tenantPermissionRulesSchema(tenantModel)` walks every `resource.action` in a body with `walkLensPath` and refuses one the lens hides (422). Why a lens: an app narrows it with the functions it already has (`picks`, `omits`, a layer on top), and layers only get darker.

The default lens:

- **Product records**, from a short list in that file (`resourcesATenantMayExtend`: contacts and segments; an app adds its own below the template line). Why a list: a resource added later is closed until someone turns it on.
- **Reading an inquiry**, through the tenant's own side: `{ "db:Inquiry": { "read": { "rel": "targetOrganization", "action": "read" } } }` lets whoever reads the organization read what was addressed to the organization or to one of its spaces (reading otherwise takes `manage`), one inquiry at a time: the received and sent lists still ask `manage`. Never `send` or `resolve`: no tenant rule makes someone able to answer.
- **An organization's spaces, to `read` or `operate` only.** An organization that wants its spaces open says so once: `{ "db:Space": { "read": { "rel": "organization", "action": "read" } } }` lets whoever reads the organization read every space (`true` would mean anyone signed in). `operate` makes them a member of each: they read its members and integrations and use its integrations.
- **Never `manage` on a space, and never the rest of the permission system's own**: a member row, a token, an integration, a sign-in provider, sending or resolving an inquiry. An action there is a gate on handing authority on. `manage` on a space is what minting its tokens, writing its members' roles, creating its integrations and resolving its inquiries ask, and rules are read at every row a check walks through, so a `manage` rule would open all of them through the space; a token minted that way would outlive the rule. `read` and `operate` mint no token, write no role and resolve no inquiry: minting a tenant's token takes `manage` ([Minting a Token](#minting-a-token)).
- **Only what the tenant can hold**, read off the tenant columns and the registry's sides (`modelsHeldUnderTenant`, beside `tenantRowsAbove`): a two-sided model counts for a tenant kind that can stand on one of its sides; a space names what has `spaceId`; an organization that and what has `organizationId`, so its tenancy and everything below it; a user what has `userId` and no organization or space is required to hold.
- **Never `own`**, on any resource.

**What a rule on a space reaches beyond the space row.** Everything that asks the space: `read` reads its member rows, its integrations and its webhook subscriptions (URLs included) as well as its records. `operate` also uses the space's integrations (their stored credentials) and creates or changes its webhook subscriptions, which keep delivering after the rule is cleared. Under `operate`, a member below it also creates integrations and projects on their own member row.

**A rule counts as something its reader holds when they grant.** The grant check reads tenant rules too, so whoever a rule covers can put that access on a holder as an entitlement. On a token or an integration it is live only: it stops when the rule is cleared. On a member row it outlasts the rule, because a member row's entitlements are backed by the tenant's owner.

Still open, on purpose: `manage` on a shown resource goes around a lock the schema sets (`"db:Contact": { "manage": true }` opens the login-mirror contact), and whoever a rule covers can hand that access to their own tokens as an entitlement. An app that wants less narrows the lens.

The lens applies twice: when the rules are written (a hidden resource or action is a 422), and when they are read (`scopedTenantPermissionRules` cuts each tenant's stored rules to the actions its lens shows, so a rule stored before the lens narrowed widens nothing).

---

### 4b. Code entries

- **actorFromRecordOmittingSensitiveFields** `packages/permissions/src/actorFromRecordOmittingSensitiveFields.ts#actorFromRecordOmittingSensitiveFields` export const actorFromRecordOmittingSensitiveFields = (
- **makeCheck** `packages/permissions/src/rebac/check.ts#makeCheck` export const makeCheck = (schemaMapOfTheCheck: SchemaMap) => {
- **check** `packages/permissions/src/rebac/check.ts#check` export const check = makeCheck(schemaMap);
- **actorIsAuthenticated** `packages/permissions/src/rebac/rebacSchemaRules.ts#actorIsAuthenticated` export const actorIsAuthenticated: ActionRule = kind.ruleKindIsOneOf(
- **actorIsUser** `packages/permissions/src/rebac/rebacSchemaRules.ts#actorIsUser` export const actorIsUser: ActionRule = kind.ruleKindIsOneOf('actor:Acting', 'model', ['User']);
- **actorIsUserOrDelegateOfUser** `packages/permissions/src/rebac/rebacSchemaRules.ts#actorIsUserOrDelegateOfUser` export const actorIsUserOrDelegateOfUser: ActionRule = {
- **actingAsAPerson** `packages/permissions/src/rebac/rebacSchemaRules.ts#actingAsAPerson` export const actingAsAPerson: ActionRule = kind.ruleForEachKind('actor:Acting', 'model', {
- **actorMayPerformActionOnOwner** `packages/permissions/src/rebac/rebacSchemaRules.ts#actorMayPerformActionOnOwner` export const actorMayPerformActionOnOwner = (
- **ownedByYouOrOrganizationOrSpaceYouManage** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownedByYouOrOrganizationOrSpaceYouManage` export const ownedByYouOrOrganizationOrSpaceYouManage = (at = ''): ActionRule => ({
- **ownerTenant** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownerTenant` export const ownerTenant = (action: 'read' | 'operate', at = ''): ActionRule => ({
- **ownerPrivateReadBranches** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownerPrivateReadBranches` export const ownerPrivateReadBranches = (at = ''): ActionRule[] => [
- **ownerAccessOperateBranches** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownerAccessOperateBranches` export const ownerAccessOperateBranches = (operateField = 'operateAccess'): ActionRule[] => [
- **ownerAccessReadBranches** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownerAccessReadBranches` export const ownerAccessReadBranches = (readField = 'readAccess'): ActionRule[] => [
- **StandardRules** `packages/permissions/src/rebac/rebacSchemaRules.ts#StandardRules` type StandardRules = { own: ActionRule; manage: ActionRule; operate: ActionRule; read: ActionRule };
- **chainedStandardActions** `packages/permissions/src/rebac/rebacSchemaRules.ts#chainedStandardActions` export const chainedStandardActions = ({ own, manage, operate, read }: StandardRules) => ({
- **memberOwnedRead** `packages/permissions/src/rebac/rebacSchemaRules.ts#memberOwnedRead` export const memberOwnedRead: ActionRule = actorMayPerformActionOnOwner('read', '', notMembers);
- **memberOwnedActions** `packages/permissions/src/rebac/rebacSchemaRules.ts#memberOwnedActions` The owner walk for rows a member may own: each arm checks the row's own ownerModel, so a member's row is reached by the member and the tenant's owner, never by the tenant's admins.
- **standardActionsFrom** `packages/permissions/src/rebac/rebacSchemaRules.ts#standardActionsFrom` const standardActionsFrom = (ruleFor: (action: string) => ActionRule) =>
- **ownerActions** `packages/permissions/src/rebac/rebacSchemaRules.ts#ownerActions` export const ownerActions = (
- **partyActions** `packages/permissions/src/rebac/rebacSchemaRules.ts#partyActions` Whoever may do it to any one party may do it to the record. `axes` names the sides that are equal parties: not every axis is one.

### 4b. Code entries

- **hydrateSpaceForPermissions** `packages/ui/src/lib/hydrateRecordForPermissions.ts#hydrateSpaceForPermissions` export const hydrateSpaceForPermissions = (
- **hydrateOrganizationUserForPermissions** `packages/ui/src/lib/hydrateRecordForPermissions.ts#hydrateOrganizationUserForPermissions` const hydrateOrganizationUserForPermissions = (
- **hydrateSpaceUserForPermissions** `packages/ui/src/lib/hydrateRecordForPermissions.ts#hydrateSpaceUserForPermissions` const hydrateSpaceUserForPermissions = (
- **hydrateOwnedRecordForPermissions** `packages/ui/src/lib/hydrateRecordForPermissions.ts#hydrateOwnedRecordForPermissions` const hydrateOwnedRecordForPermissions = (
- **hydrateSettingTargetForPermissions** `packages/ui/src/lib/hydrateRecordForPermissions.ts#hydrateSettingTargetForPermissions` Hydrates a flat frontend scalar record with parent/owner relations from Zustand store state so client-side `permissions.check(..., schemaMap, ...)` walks every relation identically to backend `hydrate()` (e.g. `Space.organization`, `OrganizationUser.user/organization`, `SpaceUser.user/space.organization`, `Integration`, `IntegrationFamily` & `Project` owners, `ProjectIntegration.project`).
