# Inquiries

<!-- toc:start -->

## Contents

- [Overview](#overview)
- [Data Model](#data-model)
  - [Status Flow](#status-flow)
- [API Endpoints](#api-endpoints)
  - [Create — context-specific routes](#create--context-specific-routes)
  - [Lifecycle — on the inquiry resource directly](#lifecycle--on-the-inquiry-resource-directly)
  - [List — sent and received](#list--sent-and-received)
  - [Admin](#admin)
- [Source & Target Resolution](#source--target-resolution)
  - [Source](#source)
  - [Target](#target)
- [Service Architecture](#service-architecture)
  - [`unique` enforcement](#unique-enforcement)
  - [`validate` — pre-create and pre-update checks](#validate--pre-create-and-pre-update-checks)
  - [The request and the response](#the-request-and-the-response)
  - [Current Services](#current-services)
  - [Asking to change a record's entitlements](#asking-to-change-a-records-entitlements)
  - [Transferring a space](#transferring-a-space)
- [Response Schemas](#response-schemas)
- [Permissions (ReBAC)](#permissions-rebac)
- [Adding a New Service](#adding-a-new-service)
  - [Status utilities (`apps/api/src/modules/inquiry/validations/validateInquiryStatus.ts`)](#status-utilities-appsapisrcmodulesinquiryvalidationsvalidateinquirystatusts)
  - [Create route permission pattern](#create-route-permission-pattern)
- [Frontend](#frontend)
  - [Constants and utilities (`packages/ui/src/lib/inquiries/queryKeys.ts`)](#constants-and-utilities-packagesuisrclibinquiriesquerykeysts)
  - [Query key invalidation maps](#query-key-invalidation-maps)
  - [`useCanActOnInquiry`](#usecanactoninquiry)
  - [UI Components](#ui-components)
    - [`InquirySourceControls`](#inquirysourcecontrols)
    - [`InquiryTargetControls`](#inquirytargetcontrols)
    - [Per-type components (`packages/ui/src/lib/inquiries/inquiryTypeComponentsFor.ts`)](#per-type-components-packagesuisrclibinquiriesinquirytypecomponentsforts)
  - [Pages](#pages)

<!-- toc:end -->

The inquiry system is a generic, type-safe workflow engine for requests that require review and approval. It handles invitations, space management requests, and any asynchronous multi-party interaction.

## Overview

An inquiry has a **source** (who sends it) and a **target** (who receives and resolves it). Both sides are represented with explicit polymorphic fields (`sourceModel` + the matching FK) rather than a single generic ID.

Every inquiry type is backed by a **service** that defines its source/target structure, content schema, validation logic, and lifecycle hooks (`handleApprove` required; `handleSend`, `handleDeny`, `handleChangesRequested`, `handleCancel` optional).

## Data Model

```prisma
model Inquiry {
  type   InquiryType
  status InquiryStatus @default(draft)

  content    Json @default("{}")    // type-specific payload, set on create
  resolution Json @default("{}")    // set on resolve (approved/denied)

  sentAt    DateTime?  // set once on first send; not cleared when moved back to draft
  expiresAt DateTime?  // set on send via computeExpiresAt(type); reset on changesRequested; cleared on terminal status or when moved back to draft

  // Source (who sends) — false polymorphism
  sourceModel          InquiryResourceModel
  sourceUserId         String?
  sourceOrganizationId String?
  sourceSpaceId        String?
  sourceIntegrationId  String?
  sourceTokenId        String?
  sourceProjectId      String?

  // Target (who receives) — same columns with the target prefix
  targetModel          InquiryResourceModel
  targetUserId         String?
  targetOrganizationId String?
  targetSpaceId        String?
  targetIntegrationId  String?
  targetTokenId        String?
  targetProjectId      String?
}

enum InquiryResourceModel {
  admin | User | OrganizationUser | Organization | Space | SpaceUser | Integration | Token | Project
}
```

Both ends carry a real relation per party: `sourceUser`, `sourceOrganization`, `sourceSpace`, `sourceIntegration`, `sourceToken`, `sourceProject`, plus the membership relations `sourceOrganizationUser` (on `[sourceOrganizationId, sourceUserId]`) and `sourceSpaceUser` (on `[sourceOrganizationId, sourceSpaceId, sourceUserId]`); the target side mirrors them. A membership party has no column of its own: it fills the user + organization (+ space) columns. `admin` has no FK. The relations cascade on delete in the database, but no party can be hard-deleted (every party model is soft-delete); a soft-deleted party cancels its open inquiries and keeps every inquiry not-deleted (see *Data Model*).

### Status Flow

```
draft → sent → approved
             → denied
             → changesRequested → sent (source revises and re-sends)
                                → canceled

draft → canceled
sent  → canceled
```

| Status | Description |
|--------|-------------|
| `draft` | Created but not yet sent. Editable. |
| `sent` | Sent to target. Awaiting resolution. |
| `changesRequested` | Target asked source to revise and re-send. |
| `approved` | Target approved. Service's side effect has run. |
| `denied` | Target denied. Runs `handleDeny` and emits `<type>.denied`. |
| `canceled` | Source withdrew the inquiry. |

## API Endpoints

### Create — context-specific routes

Each source context has its own create endpoint. The source fields (`sourceModel`, `sourceUserId`, etc.) are inferred server-side and cannot be spoofed.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/v1/me/inquiries` | Create inquiry from current user |
| `POST` | `/api/v1/organization/:id/inquiries` | Create inquiry from an organization |
| `POST` | `/api/v1/space/:id/inquiries` | Create inquiry from a space |
| `POST` | `/api/admin/inquiry` | Create inquiry from admin (superadmin only) |

Who may create is the type's `send` rule (see [Permissions](#permissions-rebac)), checked inside `createInquiry`.

**Create body:**
```typescript
{
  type: InquiryType;
  targetModel: InquiryResourceModel;
  content: Record<string, unknown>;   // validated against service's contentSchema
  status?: 'draft' | 'sent';          // defaults to 'draft'; 'sent' sends immediately
  targetUserId?: string;              // User (or targetEmail), OrganizationUser, SpaceUser
  targetEmail?: string;               // User only; creates a guest user if not found
  targetOrganizationId?: string;      // Organization, OrganizationUser
  targetOrganizationSlug?: string;    // Organization, or Space with targetSpaceSlug
  targetSpaceId?: string;             // Space, SpaceUser
  targetSpaceSlug?: string;
}
```

Returns the shared [inquiry response](#response-schemas).

**Which `targetModel` and `content` a type takes:** `GET /api/v1/inquiry/info` (public) lists, for every registered service, its `sources`, `targets`, the JSON Schema of `content`, of the extra resolve-body fields (`resolutionInput`) and of the stored `resolution`, plus `unique` and `defaultExpirationDays`. It is generated from `inquiryServices`, so a new service appears there without route changes. A `targetModel` outside `targets` answers 422 (`validateInquiryTypeAcceptsSourceAndTargetModels`); content that fails `contentSchema` answers 422 too.

### Lifecycle — on the inquiry resource directly

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| `GET` | `/api/v1/inquiry/:id` | `read` | Get a single inquiry |
| `PATCH` | `/api/v1/inquiry/:id` | `send` | Update `content`; `status: draft` moves it back to draft (clears `expiresAt`), `status: sent` sends it. Allowed in draft, sent, or changesRequested |
| `POST` | `/api/v1/inquiry/:id/send` | `send` | Send a draft or changesRequested inquiry |
| `POST` | `/api/v1/inquiry/:id/resolve` | `resolve` | Approve, deny, or request changes |
| `DELETE` | `/api/v1/inquiry/:id/cancel` | `send` | Cancel (source only): sets `canceled` and clears `expiresAt`; the inquiry stays not-deleted, so both sides see it withdrawn |

**Every state-changing action carries the version the actor saw.** `expectedUpdatedAt` is the inquiry's `updatedAt` as the actor read it: in the body of `PATCH`, `/send` and `/resolve`, and as a query parameter on `DELETE /cancel`. `lockInquiryAtVersion` row-locks the inquiry (`db.findForUpdate`, inside the action's `db.txn`) and answers **409** when the version moved, so an edit between reading and approving fails the approval instead of approving something nobody looked at. The status checks run on the locked row. The UI hooks send `inquiry.updatedAt` on every mutation.

**Resolve body:**
```typescript
{
  status: 'approved' | 'denied' | 'changesRequested';
  expectedUpdatedAt: string;   // the updatedAt you read
  explanation?: string;
}
```

### List — sent and received

Each context exposes two list endpoints. Requires `manage` on the parent resource.

| Method | Path | Returns |
|--------|------|---------|
| `GET` | `/api/v1/me/inquiries/sent` | Inquiries sent by me |
| `GET` | `/api/v1/me/inquiries/received` | Non-draft inquiries received by me |
| `GET` | `/api/v1/organization/:id/inquiries/sent` | Inquiries sent by this org |
| `GET` | `/api/v1/organization/:id/inquiries/received` | Non-draft inquiries received by this org |
| `GET` | `/api/v1/space/:id/inquiries/sent` | Inquiries sent by this space |
| `GET` | `/api/v1/space/:id/inquiries/received` | Non-draft inquiries received by this space |

- Sent and received lists use the same [inquiry response](#response-schemas).
- Draft inquiries are always hidden from received lists

**What a list holds.** Each owner's list holds what is addressed to it and to what it holds beneath it: an organization's holds the inquiries on the organization, its integrations, their tokens and its projects. It does not hold a space's or a member's; those are in the space's list and the member's own. The filter is `wherePolymorphicPartyIsOneOf('Inquiry', '<side>Model', [{ ownerIdsByModel: owner }])` (`packages/db/src/registries/wherePolymorphicPartyIsOneOf.ts`): one flat filter on the side's own columns, because each row carries the owner keys of what it names. The owner is given by the models it is keyed on (`OwnerIdsByModel`) with null for "holds none": `{ Organization: id, Space: null, User: null }` is the organization alone.

**Ancestor owner columns.** An inquiry whose side names an Integration, Token or Project also receives that record's owner columns on the same side (`targetTokenId` plus `targetIntegrationId` and `targetOrganizationId`), injected by the ancestor-owner-columns hook ([DATABASE.md](DATABASE.md#ancestor-owner-columns)). So the row itself says whose it is, for attribution, audit and events. `inquiryAncestorOwnerColumns.test.ts` checks each owner's list holds its own and what it holds beneath it, and nothing a member or space holds. A space's inquiries carry its organization in a composite key, so a transfer re-keys them and the ones addressed to what the space holds.

### Admin

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/admin/inquiry` | List all inquiries (paginated, searchable) |

## Source & Target Resolution

### Source

`resolveInquirySource` infers the source from the route context; the admin controller passes `admin` itself:

```
POST /organization/:id/inquiries → sourceModel: Organization, sourceOrganizationId: org.id
POST /space/:id/inquiries        → sourceModel: Space, sourceOrganizationId: space.organizationId, sourceSpaceId: space.id
POST /me/inquiries               → sourceModel: User, sourceUserId: user.id
POST /api/admin/inquiry          → sourceModel: admin (no FK)
```

No create route sources an `OrganizationUser`, `SpaceUser`, `Integration`, `Token` or `Project` inquiry; those sources are set by the service that already holds the party.

The type's declared `sources` (`INQUIRY_TYPES` in `packages/permissions/src/rebac/inquiryTypes.ts`) are checked by `validateInquiryTypeAcceptsSourceAndTargetModels` to confirm the resolved source is valid for this inquiry type.

### Target

`resolveInquiryTarget` resolves from `body.targetModel` (already validated by `validateInquiryTypeAcceptsSourceAndTargetModels`):

- `targetModel: User` → `targetUserId` OR `targetEmail`: `findUserOrCreateGuest` (`apps/api/src/modules/user/services/findOrCreateGuest.ts`) returns the user with that normalized email or creates an unverified guest and emits `user.created` with `isGuest: true`
- `targetModel: Organization` → `targetOrganizationId` OR `targetOrganizationSlug`
- `targetModel: Space` → `targetSpaceId` OR `targetOrganizationSlug` + `targetSpaceSlug` (space slugs are org-scoped); its organization fills `targetOrganizationId`
- `targetModel: OrganizationUser` → `targetOrganizationId` + `targetUserId` (the membership must exist)
- `targetModel: SpaceUser` → `targetSpaceId` + `targetUserId` (the membership must exist; its organization fills `targetOrganizationId`)
- `targetModel: admin` → no FK, just sets the model
- `targetModel: Token` → `targetTokenId`; `targetModel: Integration` → `targetIntegrationId` (the row must exist; its ancestor owner keys are injected, never taken from the body)
- `targetModel: Project` → 422; a request body cannot name it, only a service that holds the party

Slug-based lookups are useful when callers know human-readable identifiers rather than UUIDs.

## Service Architecture

Every inquiry type maps to a service registered in `apps/api/src/modules/inquiry/services/index.ts`.

```typescript
type InquiryService<TContent, TResolution, TResolutionInput = TResolution> = {
  contentSchema: z.ZodType<TContent>;            // parsed on create/update; stored in inquiry.content
  resolutionInputSchema: z.ZodType<TResolutionInput>; // validated from the resolve request body (defaults to { explanation?: string })
  resolutionSchema: z.ZodType<TResolution>;      // full stored shape: the parsed input plus any computed fields returned by resolution hooks
  validate?(inquiry, content: TContent): Promise<void>; // called pre-create and pre-update
  handleSend?(c, inquiry: Inquiry, content: TContent): Promise<void>; // optional; runs inside sendInquiry's txn before status flips to sent
  handleApprove(c, inquiry: Inquiry, content: TContent, response: TResolutionInput): Promise<Partial<TResolution> | void>; // required; runs inside resolveInquiry's txn before the single status+resolution update; return computed fields (e.g. { spaceId }) to merge into resolution
  handleDeny?(c, inquiry: Inquiry, content: TContent, response: TResolutionInput): Promise<Partial<TResolution> | void>; // optional; runs inside resolveInquiry's txn before the single status+resolution update
  handleChangesRequested?(c, inquiry: Inquiry, content: TContent, response: TResolutionInput): Promise<Partial<TResolution> | void>; // optional; runs inside resolveInquiry's txn before the single status+resolution update
  handleCancel?(inquiry: Inquiry, content: TContent): Promise<void>; // optional; runs inside cancelInquiry's txn before status flips to canceled (no HTTP context — also runs from Prisma hooks)
  autoResolve?(c, inquiry): Promise<InquiryAutoResolution<TResolution, TResolutionInput> | void>; // optional; called once the status is sent; return a status to resolve without human review, or nothing to leave it sent
  unique?: 'targeted' | 'untargeted'; // enforces one open inquiry per source+target+type ('targeted') or per source+type regardless of target ('untargeted')
  defaultExpirationDays?: number;     // drives computeExpiresAt on send and changesRequested; undefined = no expiry
};
```

A type's parties are not on the service: they are declared once, with their permission levels, in `INQUIRY_TYPES` (`packages/permissions/src/rebac/inquiryTypes.ts`). `createInquiry` checks the resolved source and target against them (`validateInquiryTypeAcceptsSourceAndTargetModels`, 422 on mismatch).

The generic lifecycle services (`sendInquiry`, `resolveInquiry`, `cancelInquiry`) own the transaction, row lock, status validation, single `db.inquiry.update` (merging any computed fields returned by the resolution hook with `response` — including `explanation` from `baseResolutionInputSchema`), post-update re-read (so `auditLogsAsSubject` includes the audit after-hook row), and unconditional per-type app event emission (`<type>.sent`, `<type>.approved`, `<type>.denied`, `<type>.changesRequested`, `<type>.canceled`). App events wait for `db.onCommit`, so emails and WebSocket refetches never fire for a rolled-back transition. Services carry no `appEvents` map and there are no generic `inquiry.sent` / `inquiry.resolved` / `inquiry.canceled` events.

`sendInquiry` runs `handleSend?`, flips the status to `sent` with `sentAt` (first send only) and `expiresAt`, re-reads and emits `<type>.sent`, then calls `autoResolve?(c, inquiry)` with the request context, so a rule can read the sender's sign-in as well as the inquiry. When it returns nothing the inquiry stays `sent` for its target to resolve. When it returns `{ status, response?, resolution? }` (`approved`, `denied` or `changesRequested`), `sendInquiry` runs `resolveInquiry` in the same transaction, so the type's `handleApprove` / `handleDeny` / `handleChangesRequested` and its app event run exactly as they do for a person's resolution. `response` is what a resolver would send, parsed by `resolutionInputSchema`; left out, an approval sends the request back as the response and the other statuses send an empty one. `resolution` holds computed fields, merged like the ones a resolution hook returns: a field only `resolutionSchema` carries (which rule decided, say) is recorded from there, where the same field in a resolve request body is dropped. When it returns `{ status: 'canceled' }`, `sendInquiry` runs `cancelInquiry`. The three ways a send can end early mean different things. A throw (from `handleSend?` or `autoResolve?`) says the inquiry cannot be sent as it is: the whole send rolls back and it stays a draft. `denied` says the target's rule refused, and the rule's message is stored. `canceled` says the request is void and nobody decided (the sender already holds what was asked, say), the same meaning it has when a sender withdraws or a party is deleted; it stores no reason. `cancelInquiry` is the single cancellation writer for HTTP `DELETE /cancel` as well as Prisma hooks (`closeOnParentDelete` and `entitlementChangeRequests`), so every cancellation runs `handleCancel?` and emits `<type>.canceled`.

All three type params default to `BaseResolution` (`{ explanation?: string }`), so simple services need no generics:

```typescript
// No generics needed — uses defaults
export const simpleService: InquiryService = { ... };

// Typed service with custom content and resolution
export const createSpaceService: InquiryService<SpaceContent, CreateSpaceResolution> = { ... };
```

### `unique` enforcement

Setting `unique` on a service is automatically enforced — no controller code needed. `validateInquiryPreCreate` reads the flag and calls `validateUniqueInquiry`:

- `'targeted'` — one open inquiry per source + target + type (e.g. you can't invite the same user twice)
- `'untargeted'` — one open inquiry per source + type, regardless of target (e.g. a space can only have one open transfer, even to a different target org)

### `validate` — pre-create and pre-update checks

`validate(inquiry, content)` receives the **parsed, typed content** directly (not `inquiry.content`). The `inquiry` argument carries source/target FK fields needed for DB lookups. This is called:

- **On create** — before the DB write, with the incoming content
- **On update** — with the effective post-update content (incoming `content` merged over stored `inquiry.content`)

```typescript
// createSpace service
const validate = async (inquiry, content: SpaceContent) => {
  const { slug } = content; // typed — no cast needed
  const [existingSpace, existingInquiry] = await Promise.all([
    db.space.findFirst({ where: { organizationId: inquiry.sourceOrganizationId, slug } }),
    db.inquiry.findFirst({ where: { type: InquiryType.createSpace, status: { notIn: inquiryTerminalStatuses }, content: { path: ['slug'], equals: slug } } }),
  ]);
  if (existingSpace) throw makeError({ status: 409, message: 'A space with this slug already exists' });
  if (existingInquiry) throw makeError({ status: 409, message: 'An open request already exists for this slug' });
};
```

### The request and the response

An inquiry keeps both sides apart: what was asked is `inquiry.content`, and what the resolver answered is the resolve body. `handleApprove`, `handleDeny`, and `handleChangesRequested` each receive `(c, inquiry, content, response)` as separate arguments — `content` parsed by `contentSchema` and `response` parsed by `resolutionInputSchema`. Nothing is merged or computed from one onto the other; a service reads each value from the side it belongs to, and says so in its own code. An `autoResolve` approval that names no `response` sends the request back as the response, so a service always gets the thing it approves (Aron, 2026-11-16).

**A field the resolver may set** is declared in `resolutionInputSchema` and read from `response`:
```typescript
// transferSpace: the approving org may give the space another slug
const slug = response.slug ?? content.slug ?? space.slug;
```

**A field the resolver may not set** is left out of `resolutionInputSchema`, so it is never in `response`:
```typescript
// inviteOrganizationUser: the role is the inviter's
const { role } = content;
```

Why: an approval is the approver's own answer, kept beside the request, never a patch applied to it (Aron, 2026-11-15: "no merge logic and nothing computed against the request"). A shared overlay made every service's input a mix of the two with nothing saying which side a value came from.

### Current Services

| Type | Source | Target | Unique | Expiry | Side Effect |
|------|--------|--------|--------|--------|-------------|
| `inviteOrganizationUser` | Organization | User | `targeted` | 30 days | Creates `OrganizationUser`, or revives the user's removed one (`revive`) with the invited role |
| `createSpace` | Organization | admin | — | 90 days | Creates `Space` under source org |
| `updateSpace` | Space | admin | `untargeted` | 90 days | Updates `Space` with content fields |
| `transferSpace` *(currently disabled — see `tickets/FEAT-040-transfer-space-merge-org-merge-user.md`)* | Space | Organization | `untargeted` | 30 days | Moves the space and everything keyed to it into the target org; see *Transferring a space* |
| `transferArtifact` | User, Organization, Space | User, Organization, Space | — | 30 days | Moves an artifact between owners, optionally retaining read tracking for the source |
| `changeEntitlements` | User | Token, Integration | `targeted` | 30 days | Adds and removes the target's entitlements through `changeEntitlements`; see *Asking to change a record's entitlements* |

No service defines `autoResolve` — no type currently resolves automatically.

### Asking to change a record's entitlements

`changeEntitlements` is addressed to the record whose entitlements change (a Token or an Integration), never to its owner: whoever administers the record answers it (a person, never a token), and it shows in that record's owner's list through the ancestor owner keys. Someone who can read the record asks from their own inbox (`POST /api/v1/me/inquiries` with `targetModel` and `targetTokenId` or `targetIntegrationId`); a stranger is refused, so nobody probes ids or is shown another tenant's token and its owner. One open request per asker and record (`unique: 'targeted'`).

- **The request** is `{ add, remove }`: `add` is entitlement entries in the shape the direct add route takes, `remove` is row ids.
- **The response** is the approver's own `{ add, remove }`, narrower or wider than asked. An approval with neither is refused (422, in `handleApprove`): to give nothing, deny. A denial needs neither.
- **Approving is issuing.** Who may approve at all is the `resolve` level, which stands where the record's own routes declare their permission. `handleApprove` then runs the add checks those routes run (`validateTokenWrite` and `validateDelegateRole`, or `validateIntegrationRole`) and the one writer, `changeEntitlements`, with the approver as writer. An approver who could not grant an added entry directly gets the writer's 403 (a removal needs only the `resolve` level); the resolve transaction rolls back, nothing is written and the inquiry stays open (Aron, 2026-11-16: "The grantor and the person who approves the inquiry need to have access to approve that level… Otherwise, it should error and stay open").
- **The request is checked when asked.** The service's `validate` runs the writer's own entry check (`entitlementProblem`) on each `add` entry, so a request the writer would refuse (a `where` that can hold on a missing value, a malformed anchor) is refused at create and update with 422, not at approval.
- **A removed row leaves open requests.** When an entitlement row is soft-deleted, every open `changeEntitlements` request to the same holder drops that id from its `remove`, as its own audited update; a request left with nothing to add or remove is canceled (`apps/api/src/hooks/entitlementChangeRequests/hook.ts`). The request being approved is left as it was asked (it is the resolve's `sourceInquiryId`). A deleted holder cancels its open requests through the cascade (see *Data Model*).
- Member rows also hold entitlements but are not targets yet: an inquiry addressed to a member is the member's to read, and a member does not administer their own row, so nobody who could answer would see it.

### Transferring a space

Approving a transfer delegates to `apps/api/src/modules/space/services/transferSpace.ts` inside the resolution transaction (also reusable directly by org merges or admin moves). It moves the space, its members and everything downstream into the target org. A member who already belongs to the target org keeps their membership. Every other member is removed; their space membership and its rows move to the target org as tombstones, and hiring them there later does not bring the space back. Nobody becomes a not-deleted member of an org they didn't join.

1. The space is locked (`db.findForUpdate`). Its slug in the target org is the resolution's `slug` when the approver gives one (a rename, read from the response), else its current slug. A slug the target org already holds, or an open `createSpace` request for it, refuses the transfer with a 409 (`validateSpaceSlugFree`, shared with `createSpace` and `updateSpace`). The target org's Review dialog offers the rename.
2. One update tombstones every not-deleted `SpaceUser` whose user is not a not-deleted member of the target org, stamped with the transfer time; `softDeleteCascade` tombstones what they owned and deletes their tokens. Every `ResourceBinding` the old organization owns on the space is tombstoned the same way.
3. Every space member, not-deleted or tombstoned, gets a tombstoned `member` row in the target org unless they already have one (`skipDuplicates`): the `SpaceUser` → `OrganizationUser` key needs it once step 4 re-keys their space membership. Its stamp is one no space membership carries, so hiring the person revives only their org membership. Putting them back in the space is a manual re-add; the transfer revives nothing.
4. `Space.organizationId` is set. Every row keyed to the space or a space member carries the org in a composite key (`SpaceUser`; Integration, Token, EmailTemplate and EmailComponent; Inquiry and AuditLog rows keyed to a space member), so one statement re-keys them all by `ON UPDATE CASCADE`; Postgres runs every cascade of a statement before it checks the keys. `spaceFkColumns.test.ts` (`packages/db/src/registries`) fails when a Space- or SpaceUser-owned model carries an org column outside such a key.
5. The rows the cascade re-keyed are cleared from the cache (`clearSpaceRowCaches`, through `queueCacheClear`). It finds them through every cached model's composite relation to `Space` or `SpaceUser` (`spaceKeyColumns`), so a prefixed pair such as `sourceSpaceId`/`sourceOrganizationId` counts; a space reference without an org column isn't re-keyed and is left alone.

No row keyed to the space keeps the old org's membership, so reviving a membership in the old org revives nothing in the moved space. Audit rows record their context (`contextOrganizationId`) as it was when written, so the space's earlier history stays filed under the old org.

**Who may send and resolve, by type** (declared in `INQUIRY_TYPES`):

| Type | Send (source) | Resolve (target) |
|------|---------------|------------------|
| `inviteOrganizationUser` | Organization `own` for a high role (owner/admin), `manage` otherwise | User `manage` |
| `createSpace` | Organization `own` | The platform (superadmin) |
| `updateSpace` | Space `own` (a space owner, or an org owner through `space.own → org.own`) | The platform (superadmin) |
| `transferArtifact` | User, Organization, or Space `manage` | User, Organization, or Space `manage` |
| `transferSpace` | Space: `own` on the space's organization (`{ rel: 'sourceSpace.organization', action: 'own' }`) | Organization `own` |
| `changeEntitlements` | User `operate` plus `read` on the target record (`targetToken` when `targetModel = Token`, `targetIntegration` when `targetModel = Integration`) | Token `delete` (user actor) or Integration `manage` (user actor) |

`updateSpace` and `transferSpace` differ intentionally. `updateSpace` asks `own` on the space, which an org owner also holds. `transferSpace` is a rule with a dot-path `rel` to the space's organization, so the check is `own` on the organization itself: a space owner alone cannot transfer it.

## Response Schemas

Responses that return inquiry records use `InquiryItem`. Cancellation returns 204 with no body. The [include](../../apps/api/src/modules/inquiry/queries/inquiryIncludes.ts) and [response schema](../../apps/api/src/modules/inquiry/schemas/inquiryResponseSchemas.ts) give both sides the same view of the parties, their owners and the inquiry’s audit history. A row addressed to a token or integration carries the record itself alongside its owners. The target also includes the organization and space membership rows with their roles and timestamps. Tokens never include `keyHash`.

## Permissions (ReBAC)

| Action | Who can perform it |
|--------|--------------------|
| `read` | Party-wide, whatever the type, each party on its own channel (`INQUIRY_READ_LEVELS`): a person reads the sides that name them (`read` on that user): what belongs to a member, or chains through one, is the member's and never the organization's; `manage` on an organization reads the sides on the organization alone (no space, no person); `manage` on a space reads the sides on the space with no person |
| `send` | The source party's declared `send` level for that type (table above) |
| `resolve` | The target party's declared `resolve` level for that type; a platform (`admin`) target has no relation, so only a superadmin resolves it |

Reading is by ownership channel because ancestor owner keys put the organization on every row beneath it. An organization's managers see what is the organization's, including its own integrations and tokens; a member's own integration is the member's, and a space's inquiries are the space's (Aron, 2026-11-16). Seeing is not resolving: `resolve` stays the per-type level. An inquiry entitlement by a tenant path (`targetOrganization`) admits every kind that carries the key, so a grant kept to the tenant's own channel says so in its `where` (`targetSpaceId` and `targetUserId` equal null); without it the granter must be able to read every kind the path reaches.

`db:Inquiry` is the `inquiryResourcePermission` object built by `inquiryResourcePermissionFromParties(INQUIRY_TYPES)` and imported into the schema: each send and resolve branch is gated on the type and on the party model, then asks the declared action on the relation named for the side and model (`sourceOrganization`, `targetUser`). A level is an action of that model's own resource (a test checks it exists), or a plain rebac rule (`rel`, `any`, `all`, `rule`) used as written, for a case one action cannot say: an invite's role, a dot-path to a related model.

## Adding a New Service

1. Declare the type's source and target parties in [`INQUIRY_TYPES`](../../packages/permissions/src/rebac/inquiryTypes.ts). [`inquiryResourcePermissionFromParties`](../../packages/permissions/src/rebac/inquiryResourcePermission.ts) generates `send` from the source levels and `resolve` from the target levels. [The permission schema](../../packages/permissions/src/rebac/schema.ts) imports the generated rules.
2. Create `services/<type>/index.ts` implementing `InquiryService<TContent, TResolution>`
3. Define `contentSchema` (stored on create) and `resolutionInputSchema` / `resolutionSchema` (validated on resolve) in `packages/shared/src/inquiry/<type>.ts`, so web/admin type `inquiry.content` with the same schema the API parses; `baseResolutionInputSchema` lives there too
   - `resolutionInputSchema` — the copy the resolver sends back, parsed and passed to `handleApprove`, `handleDeny`, and `handleChangesRequested` as `response`; nothing in it is merged into `content`
   - `resolutionSchema` — full stored shape; extend `resolutionInputSchema` with any computed fields returned from `handleApprove` (or other resolution hooks)
   - If no computed fields, both can be the same schema
4. All five per-type lifecycle app events (`<type>.sent`, `<type>.approved`, `<type>.denied`, `<type>.changesRequested`, `<type>.canceled`) are generated automatically in `apps/api/src/appEvents/handlers/inquiry/inquiryAppEvents.ts` with the default `inquiryRead` WebSocket refetch. If a transition needs custom email, webhook, or callback behavior, add an additive `AppEventHandlerDefinition` under `apps/api/src/appEvents/handlers/inquiry/` and register it in `inquiryAppEventAdditions` (the default `inquiryRead` refetch is always composed automatically)
5. Implement `handleApprove(c, inquiry, content, response)` (required; return `Partial<TResolution>` for computed resolution fields like `{ spaceId }`) and any optional lifecycle hooks (`handleSend?`, `handleDeny?`, `handleChangesRequested?`, `handleCancel?`) that need transactional DB side effects — status writes and app-event emission are handled automatically by `sendInquiry`, `resolveInquiry`, and `cancelInquiry`
6. Add `autoResolve(c, inquiry)` only if the type can resolve without human review: return `{ status, response?, resolution? }` to approve, deny or request changes, `{ status: 'canceled' }` to cancel, nothing to leave the inquiry `sent`. A type that approves when the sender already has the authority asks the inquiry's own `resolve` rule of the sender (`holdsOnRecord(c.get('permix'), 'inquiry', inquiry, 'resolve')`) and never a check of its own: who may approve is declared once, in `INQUIRY_TYPES`, so the route's `permission: 'resolve'` and the approval at send cannot drift apart. Future: organizations may configure this via JSON rules stored on the organization record.
7. Add `validate(inquiry, content: TContent)` for pre-create/pre-update business-rule checks (slug collisions, membership checks, etc.)
8. Set `defaultExpirationDays` if the inquiry should auto-expire (e.g. `30` for invitations). Drives `computeExpiresAt` on send and changesRequested. Omit for no expiry.
9. Set `unique: 'targeted'` (one per source+target+type) or `unique: 'untargeted'` (one per source+type regardless of target) if uniqueness should be enforced — automatic
10. Register in `apps/api/src/modules/inquiry/services/index.ts`
11. Add the new type to `InquiryType` enum in `packages/db/prisma/schema/inquiry.prisma`
12. Run `bun run db:generate` in `packages/db/`
13. Add the type to `INQUIRY_TYPE_LABELS` and `packages/ui/src/lib/inquiries/inquiryTypeComponentsFor.ts` (both fail to compile without it)

### Status utilities (`apps/api/src/modules/inquiry/validations/validateInquiryStatus.ts`)

| Export | Used in | Meaning |
|--------|---------|---------|
| `inquiryTerminalStatuses` | Prisma `status: { notIn: ... }` queries | `[approved, denied, canceled]` — closed states |
| `validateInquiryIsEditable` | update controller | draft, sent, or changesRequested |
| `validateInquiryIsSendable` | `sendInquiry` | draft or changesRequested |
| `validateInquiryIsResolvable` | `resolveInquiry` (inside its row-locked txn) | sent or changesRequested |
| `validateInquiryNotExpired` | sendable, editable, and resolvable checks | 410 when `expiresAt` is past |
| `validateInquiryIsCancelable` | cancel controller | not yet in a terminal state |

### Create route permission pattern

Create routes declare a base `permission` on the owner. The inquiry's own rule is checked in `createInquiry` on the inquiry's pseudo record via `validatePseudoRecordsPermission`, which injects ancestor owner keys across every axis before hydrating and checking `'send'`:

```typescript
await validatePseudoRecordsPermission(
  c,
  'inquiry',
  [{ id: '', type: body.type, content, ...source, ...target }],
  'send',
);
```

This allows per-type permission rules (e.g. `inviteOrganizationUser` with a high role requires `own`, not just `manage`) and ancestor-owner rules (e.g. `targetOrganizationId` on an integration- or token-addressed inquiry) without redundant middleware.

## Frontend

Before caching the list, `inquiryQuery` calls the synchronous [database utility](./DATABASE.md#model-utilities) `nestIncludedRelations('Inquiry', result.data)`. When `targetToken.organizationId` matches `targetOrganization.id`, ReBAC can follow `targetToken.organization`. Each side uses its own includes. A target token can only link to `targetUser`, even when the requester is that user. A missing membership stays missing. The API hydrates records separately for its own permission checks.

### Constants and utilities (`packages/ui/src/lib/inquiries/queryKeys.ts`)

```typescript
// Backend terminal statuses — does NOT include expiry
export const INQUIRY_TERMINAL_STATUSES: InquiryStatus[] = ['approved', 'denied', 'canceled'];

// Frontend terminal check — also treats past-expiresAt as terminal
export const isInquiryClosedOrExpired = (inq: { status: InquiryStatus; expiresAt?: string | null }): boolean => {
  if (INQUIRY_TERMINAL_STATUSES.includes(inq.status)) return true;
  if (inq.expiresAt && new Date(inq.expiresAt) < new Date()) return true;
  return false;
};

// Human-readable labels per type
export const INQUIRY_TYPE_LABELS: Record<InquiryType, string>;
```

`isInquiryClosedOrExpired` differs from `inquiryTerminalStatuses` (backend): the frontend also treats an expired inquiry as terminal so controls disable immediately without a server round-trip.

### Query key invalidation maps

```typescript
// Keys to invalidate when the SOURCE side mutates (cancel/delete)
export const queryKeysToInvalidateWhenSourceMutates: Record<InquiryType, (inq: InquiryMeta) => QueryKey[]>;

// Keys to invalidate when the TARGET side mutates (resolve/approve/deny)
export const queryKeysToInvalidateWhenTargetMutates: Record<InquiryType, (inq: InquiryMeta) => QueryKey[]>;
```

Each service that resolves in a list (e.g. `transferSpace` received by an org) must add the relevant query key to `queryKeysToInvalidateWhenTargetMutates` so the list refetches after approval.

### `useCanActOnInquiry`

```typescript
// packages/ui/src/hooks/useCanActOnInquiry.ts
useCanActOnInquiry(
  inquiry: CheckableInquiry, // { type, sourceModel, targetModel, content? }: a stored inquiry, or a draft
  action: ActionRule,
  side: 'source' | 'target',
): boolean
```

Side-aware permission check. `side` determines which side of the inquiry the current tenant context fills:

- `'source'` — fills `sourceUser` / `sourceOrganization` / `sourceSpace` from tenant context (used in sent-list views and send forms)
- `'target'` — fills `targetUser` / `targetOrganization` / `targetSpace` from tenant context (used in received-list views)

Fields on the inquiry take precedence over context, including explicit `null` values. Context supplies defaults for fields omitted by drafts.

`db:Inquiry` gates every send and resolve branch on `sourceModel` / `targetModel`, so a check needs both models and the type. A form that offers sending an inquiry not yet created passes a draft (`{ type: 'transferSpace', sourceModel: 'Space', targetModel: 'Organization' }`). Where the parties come from a prop or the check runs per option (the invite form checks each role), build the record with `inquiryRecordForPermissionCheck(inquiry, side, parties)` (`packages/ui/src/lib/inquiries/inquiryRecordForPermissionCheck.ts`), the builder the hook uses, and pass it to `canActOnRecordIfPresent`. Never hand-roll the record.

### UI Components

#### `InquirySourceControls`

```typescript
// packages/ui/src/components/inquiries/InquirySourceControls.tsx
<InquirySourceControls inquiry={InquiryItem} size? />
```

Renders Edit / Send / Cancel buttons for the source side. Buttons are conditionally shown based on `isInquiryClosedOrExpired` and status:
- **Edit** — visible when not terminal and the type has a `source.compose` component (opens it)
- **Send** — visible when status is `draft` or `changesRequested`
- **Cancel** — visible when not terminal and status is `sent` or `draft`

All buttons are disabled when `useCanActOnInquiry(inquiry, 'send', 'source')` is false or the row is still the optimistic placeholder.

#### `InquiryTargetControls`

```typescript
// packages/ui/src/components/inquiries/InquiryTargetControls.tsx
<InquiryTargetControls inquiry={InquiryItem} size? />
```

Renders Approve and Decline. A type's review replaces quick approval unless the type allows `canApproveWithoutReview` (an optional transfer slug). Permission requests send the complete selected rows and removal IDs with the version shown in the dialog. To grant nothing, decline. Visible when not terminal and status is `sent` or `changesRequested`. Disabled when `useCanActOnInquiry(inquiry, 'resolve', 'target')` is false.

#### Per-type components (`packages/ui/src/lib/inquiries/inquiryTypeComponentsFor.ts`)

`typeComponents/<type>.tsx` exports a type's `{ label, source?, target? }`: `source.summary` / `detail` / `compose` and `target.summary` / `detail` / `review`. `inquiryTypeComponentsFor.ts` lists every `InquiryType`, so a new type does not compile until it has an entry; `undefined` means the generic rows and buttons. List pages and the controls read them through `inquiryTypeComponentsFor(type)`.

### Pages

| Page | Location | Description |
|------|----------|-------------|
| `InquiriesPage` | `packages/ui/src/pages/InquiriesPage.tsx` | Sent or received inquiries (`direction`, optional type `filters`) for the current context, via `sentInquiryContextQueries` / `receivedInquiryContextQueries` |
| `AdminInquiriesPage` | `packages/ui/src/pages/AdminInquiriesPage.tsx` | Admin view — all inquiries paginated |
| `SpaceUpdateInquiryPage` | `packages/ui/src/pages/SpaceUpdateInquiryPage.tsx` | Draft/edit/send a `updateSpace` inquiry |
| `SpaceTransferInquiryPage` | `packages/ui/src/pages/SpaceTransferInquiryPage.tsx` | Draft/edit/send a `transferSpace` inquiry |
| `OrganizationSentInvitationsPage` | `packages/ui/src/pages/OrganizationSentInvitationsPage.tsx` | `InquiriesPage` with `direction="sent"` filtered to `inviteOrganizationUser` |

`UserReceivedInvitationsPage`, `OrganizationSpaceApplicationsPage` and `OrganizationIncomingTransfersPage` are the same kind of filtered `InquiriesPage`.
