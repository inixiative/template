<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Roles, Permix, entitlements & middleware: Warden knowledge (template)

**Routing:** Is this about template roles, Permix installation, Entitlement rows, delegation, or route permission middleware: PlatformRole, Role (owner > admin > member > viewer), roleToStandardAction, isSuperadmin, permissionsOfUser, organizationOwnerPermissions, spaceOwnerPermissions, fetchPermissionsOfDelegateOwner, narrowOwnerPermissionsToDelegate, installPermissions, permixIdsWithAction, full / delegateFull, Entitlement table (sourceModel, sourceId, sourcePath, targetModel, targetId, resource, actions, where, lens), changeEntitlements (CI rule entitlement-writer-only), entitlementRows (toEntitlementEntry, toEntitlementInput, entitlementEntriesOfHolder, isSameEntitlement), validateEntitlementLens, lensPathsThatDropId, mergeProjections (chimera merge), validatePermission, validateSubmodelPermission, pseudoRecordOfSubmodel, or frontend usePermission / canActOnRecordIfPresent? Jobs: gating an API route, granting or revoking entitlements, narrowing delegate/token permissions, merging multi-path lens projections, or checking role hierarchy.

## Glossary

**PlatformRole**
User-level platform role (`user` | `superadmin`). `isSuperadmin` bypasses every check on any credential (except spoofing a superadmin, which stays 403).

**Role**
Standard 4-tier tenant/delegate role enum (`owner` > `admin` > `member` > `viewer`), mapped to `StandardAction` (`own`, `manage`, `operate`, `read`) via `roleToStandardAction`.

**Entitlement**
Single Prisma table (`packages/db/prisma/schema/entitlement.prisma`) storing every scoped grant beyond a role: `sourceModel`/`sourceId`/`sourcePath` (anchor), `targetModel`/`targetId` (holder: `Token`, `Integration`, `OrganizationUser`, `SpaceUser`), `resource`, `actions`, positive `where`, and optional `lens`. Immutable once created; revoked via soft-delete.

**changeEntitlements**
The sole sanctioned writer for `Entitlement` rows (`apps/api/src/lib/permissions/changeEntitlements.ts`), enforced by CI rule `entitlement-writer-only`; runs inside `db.txn()` and the holder's `entitlements` owner lock.

**entitlementRows helpers**
Bridge in `packages/permissions/src/entitlementRows.ts` (`toEntitlementEntry`, `toEntitlementInput`, `entitlementEntriesOfHolder`, `isSameEntitlement`) translating between Prisma `Entitlement` rows and `@inixiative/permissions` `EntitlementEntry`.

**full / delegateFull**
Boolean flag on `Token` / `Integration` giving the holder all of its owner's authority without a role cap; setting it requires `delegateFull` on the owner.

**permissionsOfUser / fetchPermissionsOfDelegateOwner / narrowOwnerPermissionsToDelegate**
Read-time permission resolution building a `Permix` instance for a user or a delegate (`Token`/`Integration`) capped live by its owner chain.

**permixIdsWithAction**
Helper (`packages/permissions/src/permix.ts`) extracting resource IDs where the current `Permix` holds a `StandardAction` directly or via self-anchored entitlement.

**validateEntitlementLens / lensPathsThatDropId**
Write-time guard (`entitlementLens` DB hook) ensuring every stored `Entitlement.lens` is a valid narrowing over the resource's base lens and never hides `id` on any model that has one.

**mergeProjections**
Multi-path lens projection merger (`packages/permissions/src/lens/mergeProjections.ts`) combining objects across admission paths by `id` (chimera union), preserving source order and returning path `attribution`.

**validatePermission / validateSubmodelPermission**
Route middleware (`apps/api/src/middleware/validations/`) checking an action on the route's loaded record (403 on fail) or on a submodel pseudo-record under the loaded owner (`pseudoRecordOfSubmodel`).

## 1. What this Warden covers

Role tiers, per-request `Permix` installation, `full` / `delegateFull`, read-time delegate narrowing, the unified `Entitlement` table and `changeEntitlements` writer, lens preservation of `id` and `mergeProjections`, route validation middleware (`validatePermission`, `validateSubmodelPermission`), and frontend permission hooks.

### When NOT to speak
- `schemaMap` rule definitions, `tenantPermissionRules`, Record Access (`readAccess`/`operateAccess`), or row `permissionRules` -> `permissions-rebac`.
- Member rows (`OrganizationUser`/`SpaceUser`), `memberSelfGrant`, or `memberRoleTransitions` -> `permissions-members`.
- `@inixiative/permissions` library internals -> `lib-permissions`.
- `Token` minting routes / auth middleware -> `tokens-providers` / `auth-middleware-users`.

## 2. The domain

Permissions separate **who holds what** (installed into per-request `Permix` from roles + `Entitlement` rows, narrowed live by owner chains) from **what an action requires** (`schemaMap` in `permissions-rebac`). Entitlements live in one `Entitlement` table and are mutated strictly through `changeEntitlements` (CI-enforced).

### Sibling comparison: route authorization middleware

| Member | Use when | Not when |
|---|---|---|
| **`validatePermission(action)`** | Route operates on a loaded record (`GET /:id`, `PATCH /:id`, `DELETE /:id`) | Creating or listing a submodel under an owner (use `validateSubmodelPermission`) |
| **`validateSubmodelPermission(action)`** | Create or list route under a parent/owner (`/organization/:id/contacts`, `/me/integrations`) where the rule lives on the child model | Body-dependent checks (token role, `full`, integration role, inquiry `send`) — run `check()` in service/controller |
| **Controller/service `check()`** | Action depends on request body fields or multiple records (e.g. `POST /project/:id/projectIntegrations`) | Standard single-record routes (use middleware) |

### Errors & refusals
- HTTP 403: `validatePermission` / `validateSubmodelPermission` failure, or attempting to grant an entitlement the writer doesn't hold (`canGrantEntitlement`).
- HTTP 422: malformed `EntitlementInput`, `Entitlement.lens` that drops `id` or fails `validateNarrowing`, or trying to add entitlements to a `full` holder.
- HTTP 404: removing an `Entitlement` row ID not held by the target holder.

## 3. Everything that exists here, by class

### Class `permissions-roles`
- **roleToStandardAction / isSuperadmin** `packages/permissions/src/roles/shared.ts` [helper] Map `Role` to `StandardAction` and check `PlatformRole.superadmin` | Say: "convert role to standard action", "check if user is superadmin" | Use: `roleToStandardAction(member.role)` | Reach: `import { isSuperadmin, roleToStandardAction } from '@template/permissions'`
- **permissionsOfUser / organizationOwnerPermissions / spaceOwnerPermissions** `packages/permissions/src/roles/permissionsOfUser.ts` [primitive] Build permission entries for a user or synthetic tenant owner backing entitlements | Say: "compute user permissions from memberships" | Use: `permissionsOfUser(user)` | Reach: `import { permissionsOfUser } from '@template/permissions'`
- **permissionEntryForOrganizationRole / permissionEntryForSpaceRole** `packages/permissions/src/roles/` [helper] Convert org/space membership role into Permix entries | Say: "build permission entry for an org or space role" | Use: `permissionEntryForOrganizationRole(orgId, role)` | Reach: `import { permissionEntryForOrganizationRole, permissionEntryForSpaceRole } from '@template/permissions'`
- **toEntitlementEntry / toEntitlementInput / entitlementEntriesOfHolder / isSameEntitlement** `packages/permissions/src/entitlementRows.ts` [helper] Translate between Prisma `Entitlement` rows and library `EntitlementEntry` | Say: "convert Entitlement DB rows for permix" | Use: `entitlementEntriesOfHolder(holder)` | Reach: `import { entitlementEntriesOfHolder, toEntitlementEntry } from '@template/permissions'`
- **changeEntitlements** `apps/api/src/lib/permissions/changeEntitlements.ts` [primitive] Sole sanctioned writer for `Entitlement` rows (CI rule `entitlement-writer-only`) | Say: "grant or revoke entitlements on a token, integration, or member" | Use: `await changeEntitlements(c, holder, { add, remove })` | Reach: `apps/api/src/lib/permissions/changeEntitlements.ts`
- **validateEntitlementLens / lensPathsThatDropId / mergeProjections** `packages/permissions/src/lens/` [primitive] Enforce `id` preservation on `Entitlement.lens` and chimera-merge multi-path projections by `id` | Say: "merge multi-path lens projections", "validate entitlement lens keeps id" | Use: `mergeProjections(sourceRows, projections)` | Reach: `packages/permissions/src/lens/mergeProjections.ts`
- **validatePermission / validateSubmodelPermission / pseudoRecordOfSubmodel** `apps/api/src/middleware/validations/` [primitive] Hono route middleware enforcing `schemaMap` actions | Say: "protect an API route with permission middleware" | Use: `validatePermission('manage')` / `validateSubmodelPermission('create')` | Reach: `apps/api/src/middleware/validations/validatePermission.ts`

## 4. The specifics, in full

## Roles

### PlatformRole

```prisma
enum PlatformRole {
  user        // Default - normal user
  superadmin  // Bypasses all permission checks
}
```

Superadmins:
- pass every `check` (`permix.setSuperadmin(true)`), on any credential;
- can access admin routes, and only there see soft-deleted rows (the admin router runs inside `db.withDeleted`);
- can spoof other users.

### Role

```prisma
enum Role {
  owner
  admin
  member
  viewer
}
```

The same enum is the role of a member at its tenant and the role of a delegate.

### Role Hierarchy

```typescript
// packages/permissions/src/roles/shared.ts
export const roleHierarchy = ['viewer', 'member', 'admin', 'owner'] as const;
```

`roleToStandardAction(role)` maps a role to the one standard action it names: `owner` is `own`, `admin` is `manage`, `member` is `operate`, `viewer` is `read`. The library's `capAtRole(schema, entry, ceiling)` keeps an entry at a ceiling, the role's standard action: every action on the entry's resource that the ceiling reaches by pure delegation and the entry holds or implies ([building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md)).

```typescript
// packages/permissions/src/roles/organization.ts
export const organizationRoles = {
  owner: { organization: { own: true } },
  admin: { organization: { manage: true } },
  member: { organization: { operate: true } },
  viewer: { organization: { read: true } },
} as const;
```

---

## Actions

### Every Action Is an Action on the Record

An action in the schema is something you do to the record it is defined on, never something the record does. `operate` on M1 means acting as M1; `manage` on I1 means administering I1; `delete` on a token means revoking it. What a delegate can reach elsewhere is not an action on the delegate: it is the delegate's permissions, installed when it signs in.

### The Standard Chain

`read`, `operate`, `manage` and `own` are the standard actions. On a model that chains them, each one is implied by the one above it on the same record, so holding `own` is holding all four. `chainedStandardActions` builds this, and `ownerActions` uses it. Three kinds of model differ, each declared in `standardActionsChain.test.ts`:

- **Member rows** (`db:OrganizationUser`, `db:SpaceUser`): `manage` and `own` do not imply `operate`. Administering a member row is not being the member.
- **Integrations** and **projects** have no `own`; `read`, `operate` and `manage` chain.
- **Contacts** (`db:Contact`): `manage` also requires the contact's `source` not to be `userCreation`, so it does not chain past `manage`.

Actions outside the four (`create`, `delete`, `leave`, `delegateFull`, `send`, `resolve`, `user.redact`, ...) are not part of the chain; they delegate only where their rule says so.

### Actions on Their Own Models

Every action lives on the model it acts on; a dotted action is named after its model (`packages/permissions/src/rebac/principals.test.ts`):

```typescript
// packages/permissions/src/client.ts
export const OrganizationAction = { ...StandardAction, create: 'create', delete: 'delete' };
export const UserAction = { ...StandardAction, redactUser: 'user.redact', rotateUserJwts: 'user.rotateJwts', changePassword: 'user.changePassword' };
export const TokenAction = { create: 'create', delete: 'delete' };
```

Creating checks `create` on a pseudo record of the model being created (token create in `createToken`, organization create in `organizationCreate`).

### Person-Only Actions

Some actions are for a person, not a token: minting and updating a token (`create` on `db:Token`), deleting an organization, `user.redact`, `user.rotateJwts`, `user.changePassword`, `user.manageTwoFactor`, and `delegateFull` on every model that has it. Their rules include `actorIsUser` (`actor:Acting.model equals User`). Creating an organization takes a user behind the actor: `actorIsUser` or `actorIsDelegateOfUser` (a token owned by a user). A token holding `own` still cannot take a person-only action, and because the grant check runs with no actor, a person-only action can never be granted as an entitlement.

**Why `RouteArgs.forbid` stays outside the permission schema:**

| Mechanism | Lives in | Enforced on regular API tokens? | Enforced on superadmin? | Use when… |
|---|---|---|---|---|
| `actorIsUser` rule | ReBAC schema (`packages/permissions/src/rebac/schema.ts`) | Yes (`403`) | **No** (superadmin passes every ReBAC check on any credential) | An action is normally person-only, but superadmin authority may still exercise it on any credential |
| `RouteArgs.forbid` (`tokens`, `jwt`, `spoof`, `batch`) | Route template (`apps/api/src/middleware/auth/forbidAuthMiddleware.ts`) | Yes (`403` / `400`, accumulated in `details`, published as `x-forbid-*` in OpenAPI) | **Yes** (cannot be bypassed by superadmin) | A transport or credential boundary must hold universally (2FA management, password changes, JWT rotation, account redaction, unbatchable routes) |

See [AUTH.md](./AUTH.md#two-factor-authentication-passkey--totp).

### The Actor

The table says what a principal holds. The actor says only who is acting: `permix.setActor(actorFromRecordOmittingSensitiveFields(model, record))` (`packages/permissions/src/actorFromRecordOmittingSensitiveFields.ts`) gives `{ model, record }`, with `model` `User` for a JWT or spoof and `Token` for any API token, and `record` the row's columns with its sensitive fields omitted. The check hands its rows to every rule as the `actor` field map (`packages/db/src/schemaMap.ts`), which is supplied: the schema map declares a bridge with no join from every model of `db` to each actor model, so a rule on any record reads them and their rows are given with the check, never loaded. `actor:Acting.model` says which kind is acting, and `actor:User` or `actor:Token` is that kind's row. A token request gives no `actor:User` row, so a rule on one never passes for a token. Actor rules gate person-only actions and say which kind of party a [transition](#transitions) allows (`actingAsAPerson`, `actingAsTheRecordsIntegration`); who is related to what is decided by walking relations. With nobody acting, an actor rule denies and the table still answers everything else.

---

### Transitions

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

---

## Full and delegateFull

### What Full Is

`full` makes a delegate its owner: the owner's permissions are installed unchanged, on every request (`narrowOwnerPermissionsToDelegate` returns `owner` as is). Writing `full` clears the delegate's role before the write and tombstones its not-deleted entitlement rows after it (the `fullDelegate` hook, `apps/api/src/hooks/fullDelegate/hook.ts`); the same hook refuses any `Entitlement` row created for a `full` delegate (422), through the writer or not. The schema never reads `full`, on the record or on the actor (CI rule `rebac-schema-never-reads-full`).

### Who May Set It

Setting `full` is the action `delegateFull` on the delegate's owner. `validateFullGrant` (`apps/api/src/lib/permissions/validateFullGrant.ts`) is one check:

```typescript
check(writer, schemaMap, model, delegate, {
  rel: toAccessor(delegate.ownerModel as string),
  action: 'delegateFull',
});
```

`delegateFull` is person-only on every model that has it:

| Delegate's owner | `delegateFull` held by |
|---|---|
| a user (U1) | U1 (`own` on U1) |
| a member (M1, SM1) | the member's user (`operate` on the row) |
| a user's integration | that user |
| a member's integration (I1) | the member's user (`operate` on M1) |
| a tenant's integration (IO) | the tenant's owner (`own` on O1) |
| a tenant (O1, S1) | nobody: `db:Organization` and `db:Space` have no `delegateFull` |

So U1 mints a full token on M1 and makes I1 full; the owner of O1 mints a full token on IO and an admin does not; nobody makes O1's own token or IO itself full; a token never sets `full`, even one holding everything its user holds (`packages/permissions/src/rebac/delegateFull.test.ts`). A refusal is 403.

### The Backstop Rules

`fullDelegateRules` (`apps/api/src/hooks/rules/fullDelegateRules.ts`, enforced on every write by the rules hook through `RulesRegistry`) states where `full` may sit, on the row's own columns:

- `full` takes no role;
- an integration is `full` only when owned by a User, OrganizationUser or SpaceUser;
- a token is `full` only when owned by a User, OrganizationUser, SpaceUser or Integration.

A delegate that is not `full` and has no role and no entitlements is not refused, on any write or at sign-in: it holds nothing, because the library treats an empty delegate as the empty permissions (`@inixiative/permissions` README, "Silence never widens"). Taking the role off, or removing the last entitlement row, leaves such a delegate. A member row always has a role.

`validateFullGrant` answers first on API writes, so a person is refused with 403. The rules catch what never goes through it: a superadmin (who passes every check, `delegateFull` included) and writes outside the API (seeds, jobs, scripts). They refuse with 422.

---

## Resolution at Read Time

### Hydration

`hydrate(accessor, record)` and `hydrateMany(accessor, records)` (`packages/db/src/hydrate/hydrate.ts`) wrap the library's `makeHydrator` over the Prisma field map (`mapName: 'db'`, the same field map the checks walk; one hydrator per field map), loading each layer's parents in batch via `loadMany` → `fetchCachedRecordsWithTargetEntitlements` (backed by `fetchManyThroughCache` — one Redis `MGET` + generation capture, one `findMany` per key shape inside `auditActorContext.withoutDeleted`, and generation-checked `publishComputed`; single-key loads and transactional `db.cacheOverlay()` calls delegate to `fetchThroughCache`). It follows every to-one relation that owns its foreign key, by every column of a composite key, and on a polymorphic record every relation whose columns are set. It owns those relations: a value the caller put under a to-one relation is dropped unless the hydrator loaded it, so attach a hand-made relation after hydrating. A list is left as given unless it is declared `down` ([Crossing a List](#crossing-a-list-down)). A relation tagged `/// @permissions(hydrate: false)` in the Prisma schema is not followed, and an edge back to a record already on the path is cut. Every load computes inside `db.withoutDeleted`, so a check run inside a `db.withDeleted` block never sees a tombstoned member, organization or integration. `fetchCachedRecordWithTargetEntitlements` / `fetchCachedRecordsWithTargetEntitlements` load a `Token`, `Integration`, `OrganizationUser` or `SpaceUser` with its not-deleted entitlement rows (`includeTargetEntitlements(model)`, ordered by `createdAt`, `id`) and any `@permissions(down: [...])` lists, and cache them under one key shape. `findUserWithRelations` and `fetchTokenContext` read the same way. The rows turn into the library's entries at check time, where a holder is handed to the library (`entitlementEntriesOfHolder` in `@template/permissions`, which also prunes them with `wellFormedEntitlements`). A write to an `Entitlement` row clears its target's cache keys (its parent edge, [HOOKS.md](HOOKS.md#parent-edges)), so a revoked row is gone on the very next request.

### installPermissions

One builder fills a permix for whoever acts: `installPermissionsFor(permix, { user, token, organizationUsers, spaceUsers })` (`apps/api/src/lib/permissions/userPermissions.ts`). It resets the permix, sets the actor (the token if there is one, else the user) and the superadmin bypass from the user's platform role, then installs:

- no token (JWT or spoof): `permissionsOfUser(user.id, organizationUsers, spaceUsers)`;
- a token: `narrowOwnerPermissionsToDelegate(token, owner)`, where `owner` is those same permissions for a User-owned token and `fetchPermissionsOfDelegateOwner(token)` otherwise.

`installPermissionsFromRequestContext(c)` (`apps/api/src/lib/context/installPermissionsFromRequestContext.ts`) is the request's call. For a user who is not the requester (a job acting as a user), `fetchPermixForUser(userId)` builds the same permix on a fresh instance, or returns `null` when the user does not exist.

### permissionsOfUser

`permissionsOfUser(userId, members, spaceMembers)` (`packages/permissions/src/roles/permissionsOfUser.ts`, shared by the API and the UI) returns the permissions to install, as the library's `Permissions` (groups of entries; a group with an `owner` is entitlements backed by that owner):

1. one group with the user's own entry (`own` on the user, when a user id is given) and one role entry per member row;
2. per member row, its well-formed stored entitlements, split in two: the member self-grant, owned by the member's user, and the rest, owned by the tenant's owner.

The library's `installPermissions` sets each group up with its owner, so an owned entitlement holds only while that owner allows it on the record.

### fetchPermissionsOfDelegateOwner

`fetchPermissionsOfDelegateOwner(delegated)` (`apps/api/src/lib/permissions/ownerPermissions.ts`) builds the owner's permissions from the owner model:

| Owner model | Owner's permissions |
|---|---|
| `User` | `permissionsOfUser` for the user: the user entry, every member row and its entitlements |
| `OrganizationUser` / `SpaceUser` | `permissionsOfUser` for that one member row: its role at the tenant, its self-grant (owned by its user) and its other entitlements (owned by the tenant) |
| `Organization` / `Space` | `own` on the tenant: `organizationOwnerPermissions(organizationId)` / `spaceOwnerPermissions(spaceId)` (`packages/permissions/src/roles/permissionsOfUser.ts`) |
| `Integration` | `narrowOwnerPermissionsToDelegate(integration, fetchPermissionsOfDelegateOwner(integration))`: the integration's own permissions over its owner |

The permissions are read from the database on every request, so demote M1 and its tokens lose it on the next request.

### narrowOwnerPermissionsToDelegate

The library's `delegate` resolves a delegate from its owner's permissions; the template maps the row onto it:

```typescript
export const narrowOwnerPermissionsToDelegate = (delegated, owner) =>
  delegate(schemaMap, owner, {
    full: delegated.full,
    ceiling: delegated.role ? roleToStandardAction(delegated.role) : undefined,
    entitlements: wellFormedEntitlements(delegated.entitlements),
  });
```

- **`full`**: the owner's permissions, whole: its role entries, its entitlements, the member self-grant.
- **`role`**: only the owner's groups that have no owner of their own (role entries, the user entry), each entry capped at the role's standard action (`capAtRole`). Every owned group (entitlements, the self-grant) is dropped.
- **`entitlements`**: installed with the owner's permissions as owner: each holds only while the owner allows it on that record.

A token or integration that is not `full`, has no role and has nothing left after pruning is signed out (401) at sign-in (`fetchTokenContext`), by the same condition that refuses it on write.

### A Token on a Member Row

A token on M1 acts as M1 only if it holds `operate` on M1:

| Token on M1 | Holds | At O1 | As M1 |
|---|---|---|---|
| `full` | M1's permissions whole, self-grant included | M1's role | yes |
| role `member`, no entitlements | O1 capped at `member` | `operate` | no: it is U1's personal org token |
| role `viewer`, given `{ resource: 'db:OrganizationUser', anchor: { resource: 'db:OrganizationUser', id: M1 }, actions: { operate: true } }` | O1 at `read`, plus `operate` on M1 | `read` | yes |

Acting as M1 is the entitlement, not the role: the viewer-role token given `operate` on M1 manages I1, the owner-role token without it does nothing on I1 (`integrationsUnderOrganization.test.ts`, "a token on your member row acts as you only if it holds operate on the row"). Neither reaches SM1's things or another member's.

A token owned by U1 caps U1's permissions at its role, U1's own entry included. At `member` or above it keeps `operate` on U1, and every one of U1's member rows walks `operate` to U1, so it acts as each of U1's members. A `viewer` User token holds `read` on U1 and acts as none.

### Worked Example: I1

I1 is owned by M1. Each row is one actor; the statuses are what the routes return (`GET` checks `read`, `PATCH` checks `manage`, `DELETE` checks `delete`):

| Actor | `GET /integration/I1` | `PATCH /integration/I1` `{ name }` | `DELETE /integration/I1` |
|---|---|---|---|
| U1 (JWT) | 200 | 200 | 204 |
| T on M1, `full` | 200 | 200 | 204 |
| T on M1, role `member` | 403 | 403 | 403 |
| T on M1, role `member`, given `operate` on M1 | 200 | 200 | 204 |
| T owned by U1, `full` | 200 | 200 | 204 |
| the owner of O1 (JWT) | 200 | 403 | 204 |
| an admin of O1 (JWT) | 403 | 403 | 403 |
| another member of O1 (JWT) | 403 | 403 | 403 |
| a superadmin | 200 | 200 | 204 |

A `PATCH` that sets `role` or `full` also runs the role check below on I1 as it is and as it will be.

### A Token Never Exceeds Its Owner

A viewer member's token naming `manage` on O1 reads it and does not manage it; an admin's owner-role token manages and does not own; a space is reached exactly as far as the member reaches its organization; a member-role token on M1 minted with role `owner` holds `operate` at O1. Situations: `apps/api/src/lib/permissions/tokenNeverExceedsOwner.test.ts`, `delegatePermissions.test.ts`, `memberTokenGrants.test.ts`.

---

## Writing Delegates

### Integrations Are Delegates

An integration has a nullable `role`, `full` and `entitlements`, held over its owner (a user, a member or a tenant), and can own tokens. An integration's token (`ownerModel: Integration`) carries `integrationId` as its owner key plus its integration's own owner keys, copied at create by the `falsePolymorphism:carriedOwnerKeys` hook; the keys are tenancy, for scans, revocation and rate-limit buckets. It is listed only under its integration (`/integration/:id/tokens`), never in its tenant's list. An integration acts only through its tokens (`integrationDelegate.test.ts`, `packages/permissions/src/rebac/delegation.test.ts`).

### An Integration's Role

`validateIntegrationRole` (`apps/api/src/modules/integration/validations/validateIntegrationRole.ts`) checks the body on a hydrated pseudo integration: `validateFullGrant` when it is `full`, else `integrationRoleWrite`: `manage` on the integration, and the role being set held at its owner (`roleHeldAtOwner`: `owner` needs `own` there, `admin` `manage`, `member` `operate`, `viewer` or none `read`). On I1 the owner is M1, so U1 sets any role M1's actions allow U1: `member` through `operate` on M1, `admin` or `owner` only when U1 also administers O1.

Create runs it once; `PATCH /integration/:id` with `role` or `full` runs it on the row as it is and as it will be. Setting `role` to null is allowed; an integration left with no role and no entitlements holds nothing.

### Granting an Entitlement

A grant is an action: the writer must be able to take every action the delegate would hold, on every record the entitlement reaches. `validateEntitlementGrants` (`apps/api/src/lib/permissions/validateEntitlementGrants.ts`) fetches and hydrates the anchor, `pseudoRecordsOfEntitlement` (the library's, over `schemaMap`) builds one pseudo record per kind the entry reaches, and `canGrantEntitlement` judges every one in two passes:

1. **The writer's role table, and what it holds outright above the record.** The writer's table (no actor) takes each action on the pseudo record, and a field the record does not carry fails every rule on it. The pseudo record never carries its own key, so a rule that rests on an empty column (a null check beside `id exists`) is not grantable over many records. A rule on `actor:` rows never passes, so a person-only action is never grantable. An entitlement the writer holds counts here too, like a role on its record, when it is marked `grantsBelow` and sits on a real row above the pseudo record ([Granting below a held row](#granting-below-a-held-row)).
2. **One held entitlement.** Failing that, the entry is one entitlement the writer holds, passed on whole: same resource and anchor, each action held or reached by pure delegation (holding `manage` grants `read`), its `where` copied or narrowed (an `all` holding every conjunct of the held `where` plus more: held `C`, granted `all: [A, B, C]`), and its granter still backing each action. The lens is never copied: lenses compose down the chain ([the lens](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)). Held entitlements never combine: to pass on two, grant two.

#### Granting below a held row

An entitlement held with no `where` and no lens grants below its record, as a role there would (Aron, 2026-11-14). `entitlementEntriesOfHolder` marks every such row `grantsBelow: true` as it turns rows into entries for a table; the library counts a marked entry in the first pass only on a hydrated row above the granted record (the entry's anchor row when the entry sits under it by a path, or a row the anchor holds under its own foreign keys), never on the granted record itself or a pseudo record, and asks the same of whoever backs it at every depth. So M1's self-grant lets a `full` delegate of M1 give `manage` on I1, M1's integration, to another of M1's delegates; a holder of `manage` on S1 (no `where`, no lens) grants `manage` on S1's integrations instead of only a copy of itself.

- **Why no `where`.** A held `where` would be read on today's anchor row and left out of the grant, so the new row would outlive the condition. A row with a `where` is handed on only by the second pass, which keeps every held condition.
- **Why no lens.** The library never sees a lens; the mark is the app's statement that nothing narrows the row. A lensed row is handed on by the second pass, where its lens composes down the chain at read. Aron: "we shouldn't pass lensed grants… That way, it's just maximally open."
- **Why derived, not stored.** The mark is a fact about the row's `where` and `lens` columns, so a column would only restate them and could disagree. It is set in `entitlementEntriesOfHolder` alone, not in `toEntitlementEntry`: that one also compares rows (`isSameEntitlement`, the writer's coverage), where the lens is deliberately not part of the grant and a mark would make a lensed row and its unlensed twin unequal.
- **A capped delegate is unchanged.** A role-capped token drops its owner's entitlements (the library's `delegate` keeps only the owner's unowned groups when capping), the self-grant included, so it is still not the member and grants nothing below M1.

Situations: `apps/api/src/lib/permissions/memberGrantsBelowItself.test.ts`.

Every added entry goes through this check, whoever writes it and whatever delegate it lands on. A removal does not: it takes administering the record that holds the row (the check each remove route runs on the holder), not the right to grant it, so an admin who manages a member removes what an owner granted that member. On a token that check is `delete` (administering it), not the `create` check its add route runs. Why: taking away never hands on authority, and whoever administers a holder could already remove it whole (Aron, 2026-11-16: "Removal takes slightly fewer permissions than granting. It just takes ownership over the record, not necessarily over the entitlement"). A malformed entry or an anchor that does not exist is 422; a refusal is 403.

Each pseudo record is built from the anchor down the path: the foreign keys the parent knows, one record per kind the step admits, each with its owner placed under the anchor, ids below the anchor unknown, plus the `where`'s exact `equals` values. The `where`'s root leaves (the `where` itself, or each leaf of its top `all`; nothing nested) on the kind field are checked on each kind the first step admits, and a kind a leaf fails is dropped. So, for the owner and an admin of O1:

- `{ integration, anchor O1 via organization, delete }`: every kind of integration under O1. The owner grants it (the owner deletes all four kinds); an admin does not.
- the same with `where ownerModel = Organization`: O1's own integrations. An admin grants it.
- the same with `where ownerModel in [Organization, OrganizationUser]`: only the owner grants it (an admin holds nothing on members' integrations).
- the same with `manage`: nobody grants it unfiltered, since the owner of O1 does not manage members' integrations.
- `{ token, anchor O1 via organization, create }`: refused for everyone. Minting is person-only, and the grant check has no actor.
- a path that does not end at the anchor's model, runs through a list, or is missing on another model: 422.

Situations: `integrationGrantsUnderOrganization.test.ts`, `entitlementGrants.test.ts`, `integrationDelegate.test.ts`, `memberTokenGrants.test.ts`, `packages/permissions/src/rebac/schemaMap.test.ts`.

---

## Entitlements

Grants beyond a role. Each is one row of the `Entitlement` table (`packages/db/prisma/schema/entitlement.prisma`, [DATABASE.md](DATABASE.md#entitlement)): its **source** is the anchor (`sourceModel`, `sourceId`, `sourcePath`), its **target** the holder (a `Token`, `Integration`, `OrganizationUser` or `SpaceUser`), `resource` the model its `actions` apply to, `where` a positive json-rules condition. The grantor is never a column: it is the target's owner, re-walked live. The API speaks rows: a write takes `EntitlementInput` rows (`entitlementInputSchema`: `resource`, `actions: string[]`, `where?`, `sourceModel`, `sourceId`, `sourcePath?`), and every read of a token, integration or member row (single reads, list reads and `/me`) includes its not-deleted rows as stored under `targetEntitlements` (`EntitlementScalarSchema`). The library keeps its own words, and one small transformer in `@template/permissions` (`packages/permissions/src/entitlementRows.ts`) moves between the two only where a holder meets the library: `toEntitlementEntry` turns a row into the entry `{ resource, anchor: { resource, id, path? }, where?, actions }`, with no `path` or `where` when the row has none and `actions` as a map; `toEntitlementInput` turns an entry the library hands back (a self-grant) into a row; `entitlementEntriesOfHolder(holder)` gives the well-formed entries a holder's rows grant (`wellFormedEntitlements`, by the library's `entitlementProblem`, dropping entries another one covers). Its callers are `narrowOwnerPermissionsToDelegate` / `fetchPermissionsOfDelegateOwner`, `permissionsOfUser`, `changeEntitlements` (validation and coverage) and the `memberSelfGrant` hook. Why rows: "who holds what on this record?" is a query, and every grant and revocation is its own audit entry. How to write one: [building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md).

### How Entitlements Are Applied

An entitlement applies to a record when all three hold:

- **its anchor is reached along its path**, each polymorphic step being a kind that carries the step's keys;
- **its `where` holds** on the record (positive json-rules; a null check takes an `exists` on its row's key beside it: `all: [id exists, role equals null]`);
- **its owner still allows the action** on that record through the normal walk, so a grant never outlives or outreaches whoever backs it.

The action is checked on the record, never asked of the anchor. Who backs it: for a delegate, its owner's permissions; for a member row, the tenant's owner, except the member self-grant, backed by the member's user.

### Changing Entitlements

Entitlements are read on their holder (every read of a token, integration or member row includes `targetEntitlements`; there is no list route of their own) and change only through the holder's `entitlements` sub-resource, never through a record update, and every change goes through one writer, `changeEntitlements` (`apps/api/src/lib/permissions/changeEntitlements.ts`), inside `db.txn()` and the holder's `entitlements` owner lock:

| Route | Body | Answer |
|---|---|---|
| `POST /{token,integration,organizationUser,spaceUser}/:id/entitlements` | a JSON array of `EntitlementInput` rows | 201, every not-deleted row the holder now holds, as stored |
| `DELETE /{token,integration,organizationUser,spaceUser}/:id/entitlements` | a JSON array of `Entitlement` row ids | 204 |

- The writer must be able to change the holder: `validateMemberGrant` (`memberRoleWrite`) on a member row, `validateIntegrationRole` on an integration (plus `manage` at the route), `validateTokenWrite` on a token.
- Every added entry goes through the grant check; a removed row does not, whatever became of its anchor. A removal names not-deleted rows the holder holds; any other id is 404 and nothing changes.
- An added entry already covered (`coversEntitlement`) by a row the holder holds with no lens or the same lens is skipped. A held row equal to an added entry but for its lens (no lens counts as one) is replaced: it is removed, through the same removal check, and the entry is added unless another held row covers it. One grant holds one lens ([the lens](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)). Of equal entries in one write, the last is written.
- Rows are immutable (`immutableFields` refuses a change to any column but the tombstones): a change is a removal plus a grant. A removal is a soft delete, audited per row, as is every created row.
- A member's self-grant can't be removed ([The Member Self-Grant](#the-member-self-grant)); a `full` holder takes none. A holder left with no rows holds nothing ([The Backstop Rules](#the-backstop-rules)).
- The create body of a token or an integration may carry `entitlements`; they are written by the same writer in the same transaction as the row.
- The `entitlement-writer-only` CI rule holds the one-writer line above: a write outside `changeEntitlements` fails, nested writes and `delegate('Entitlement')` included ([SCRIPTS.md § CI Rule Scripts](./SCRIPTS.md#ci-rule-scripts)). A gap in the check is fixed inside the writer, never beside it.

### The Path Names the Anchor and the Axis; the Where Narrows

A polymorphic record carries the ids of everything above it: S1's integration has `organizationId`, I1 has `organizationId` and `userId`. The path names the anchor and the polymorphic axis; the polymorphism registry (`packages/db/src/registries/falsePolymorphism.ts`, passed to the library in `schemaMap`) says which kinds on that axis carry the relation's keys, and an entitlement reaches every one of them. The `where` narrows the kinds.

| Path from an integration | Kinds reached |
|---|---|
| `organization` | the organization's, its spaces', its members', its space members' |
| `space.organization` | its spaces' and space members' |
| `organizationUser.organization` | its members' (including as space members) |
| `user` | the user's, and the user's members' (narrow with `where ownerModel = User`) |

Sides are separate axes: `targetOrganization` reaches what O1 (or its members) received, never what it sent. A self anchor (the entitled record itself) has no path. Only the anchor's id is fixed: a record that moves within the anchor stays reached, one that moves out stops.

### Lenses Keep `id`; Paths Merge by `id`

A holder can be admitted along several delegation paths, each with its own lens (a `where` on the rows, picks and omits on their shape). The holder gets the union of what every path gives, the chimera (Aron, 2026-11-14): each object comes back through every path whose filter admits it, and the projections are merged object by object. Why: extra access from a second grantor has to reach the holder; taking one path's lens, or the intersection, drops what the second grantor gave.

- **A lens never removes `id`.** The `entitlementLens` hook (`apps/api/src/hooks/entitlementLens/hook.ts`), before every `Entitlement` create, runs `validateEntitlementLens` (`apps/api/src/lib/permissions/validateEntitlementLens.ts`). The lens must be a json-rules narrowing over the resource's base lens (`validateNarrowing`; a malformed one is a 422). The base lens comes from a resolver the validator takes (`baseLensOf`, default `lensFor`); an app whose entitlement resources are not all Prisma models passes its own, and a resource the resolver has no base lens for takes no lens (422). No visit it shows may hide `id` on a model whose field map has one (`lensPathsThatDropId`, `packages/permissions/src/lens`, over `projectLens`), and neither may a `mapDefaults` model narrowing, wherever its model is visited. It refuses rather than adding `id`, so a stored lens always says what it shows. Rows are immutable (`immutableFields` refuses a `lens` change), so create is the only way in, and every writer (`changeEntitlements`, factories, a direct create) passes the hook. The rule is template's (and Kingdom's), not json-rules': the `id` convention is ours. Why: with `id` always present, every projection can be matched object by object, and the guard sits once, on the row.
- **`mergeProjections(sourceRows, projections)`** (`packages/permissions/src/lens/mergeProjections.ts`) takes the source rows and each path's `projectRows` output over them, with the path's lens and key. Objects with one `id` become one object holding every key any path kept; a to-one is merged recursively, and every to-many list is merged by its items' `id`, recursively, never by position. A relation present in one projection beats one missing or `null` in another (`projectRows` turns a to-one its filter hides into `null`). Scalars and Json kept by two paths must be equal, and an object without `id` in a model that has one throws. Every list, the root included, follows the source rows' order, so a database `orderBy` and a cursor survive the merge and nothing depends on the order the paths are given in; the result shares no object with its inputs. Why: a plain deep merge pairs list items by index and invents rows (one item's field glued onto another's `id`), and lets a hidden `null` overwrite a shown to-one depending on order.
- **Attribution, not billing.** `attribution` names every path that admitted at least one object in the result. Each is noted as used and never charged; only the routed path's budget is charged, so there is no superset or subset calculation. A path out of budget does not admit (Aron, 2026-11-14: "It's treated as if it doesn't exist"), so the caller leaves it out before projecting, the same as a revoked one. Why: attribution answers who was involved without one provider call becoming several charges.

---

---

## Validation Middleware

Located in `apps/api/src/middleware/validations/`. There is no "is there a user" gate: every route names its action, and the action's rule decides who may take it.

### validatePermission

Checks an action on the route's loaded record:

```typescript
router.get('/:id', validatePermission('read'), handler);
router.patch('/:id', validatePermission('manage'), handler);
```

1. Gets the loaded `resource` and `resourceType` from context.
2. Hydrates the resource with the relations the check walks.
3. Checks `check(permix, resourceType, hydrated, action)`.
4. Throws 403 when it fails.

`resourceContextMiddleware` throws 404 (not found) or 409 (multiple matches) before `validatePermission` runs. Resource existence is not secret (ids appear in share links, emails, audit logs); privacy is enforced on field visibility and queries. A resource that must hide its existence needs a middleware that returns 404 when the check fails.

### validateSubmodelPermission

A route on a submodel (a create or a collection under an owner: `/organization/:id/contacts`, `/organizationUser/:id/integrations`, `/me/integrations`) checks its action on a pseudo record of the submodel, placed under the loaded owner, so the rule lives with the child model and entitlements on the child apply:

```typescript
// apps/api/src/middleware/validations/validateSubmodelPermission.ts
const { submodel, pseudoRecord } = pseudoRecordOfSubmodel(c);
const pseudo = await hydrate(submodel, { id: '', ...pseudoRecord });
check(permix, submodel, pseudo, action);
```

- `pseudoRecordOfSubmodel` (`apps/api/src/lib/permissions/pseudoRecordOfSubmodel.ts`) calls `pseudoRecordsBelowAnchor` (the library's, re-exported from `@template/permissions/rebac`), which builds the pseudo record along the owner's relation: the owner keys, the owner attached, the kind narrowed to the owner's model; `id: ''` never matches a grant keyed by a real row.
- It never reads the request body. Checks that depend on the body (a token's role or `full`, an integration's role, an inquiry's `send`) stay in their services.
- Using it on a route with no submodel throws on each request to that route (`validateSubmodelPermission.test.ts`).

Routes that still check an action on the owner (`validatePermission` on spaces, members, inquiries, customer relationships, segments) are not migrated yet.

### Lists under an owner

A model with a five-way owner (`User`, `OrganizationUser`, `Organization`, `Space`, `SpaceUser`; a token also has `Integration`) gets one list per owner kind: `/me/tokens`, `/organizationUser/:id/tokens`, `/organization/:id/tokens`, `/space/:id/tokens`, `/spaceUser/:id/tokens`, `/integration/:id/tokens`. Each tenant and member list returns exactly that owner's rows: an organization's list holds no member's rows. `/me/tokens` is the user's view across tenants: their own tokens and every membership's, each with its `organization`, `organizationUser`, `space` and `spaceUser`.

The controller filters with `submodelOwnerWhere(c)` (`apps/api/src/lib/prisma/submodelOwnerWhere.ts`): the owner keys and kind of the same placement the route's `validateSubmodelPermission('read')` checked. One check on the owner covers every row the list returns, and the two can't drift apart. Models with `readAccess` / `operateAccess` (`Project`) instead omit `validateSubmodelPermission('read')` on their owner list routes (`/me/projects`, `/user/:id/projects`, `/organization/:id/projects`, `/space/:id/projects`, `/organizationUser/:id/projects`, `/spaceUser/:id/projects`) and filter with `fetchSubmodelAccessWhere(c)` (`apps/api/src/lib/prisma/fetchSubmodelAccessWhere.ts`), which evaluates `readAccess`, `operateAccess`, and verified direct entitlements on the hydrated placement.

```typescript
const { data, pagination } = await paginate(c, db.token, {
  where: submodelOwnerWhere(c),
  omit: { keyHash: true },
});
```

A member's non-visibility list (integrations, tokens) is read by the member and by the organization's owner, never by an admin or another member (`memberOwnedLists.test.ts`); member `Project` lists return `200` filtered to the caller's visibility (`private` hidden from admins, coworkers, and outsiders). In the UI, an organization or space page shows two lists: yours there (the membership's) and the tenant's (`tokenContextQueries` / `integrationContextQueries` with `{ ownedByMyMembership: true }`).

### The user as a resource

`/me/*` routes check their action like any other route; `meResourceMiddleware` loads `actingUser(c)` as the resource, typed `user`. `actingUser(c)` is the request's user (a user JWT or a spoof), or the user of a User-owned token; anything else has no me and gets 401.

```typescript
middleware: [validateSubmodelPermission('read')]     // meReadManyContacts, -Integrations, -WebhookSubscriptions, -Tokens
middleware: [validateSubmodelPermission('create')]   // meCreateContact, -Flow, -Integration, -WebhookSubscription
middleware: [validatePermission('read')]             // the other meReadMany*
middleware: [validatePermission('operate')]          // meCreateInquiry, meCreateSegment, meEstimateReachSegment
```

Person-only situations: `apps/api/src/middleware/validations/userOnlyActions.test.ts`, `apps/api/src/lib/context/userActsDirectly.test.ts`.

---

## Frontend Checks

The frontend runs the same ReBAC engine. `permissions.installPermissionsForUser(me)` (`packages/ui/src/store/slices/permissions.ts`) loads the user's own, organization and space permissions from `/me` through `permissionsOfUser`, mirroring the backend setup. A superadmin gets `permix.setSuperadmin(true)` and every check passes.

| Layer | Entry point |
|-------|-------------|
| Route | `validatePermission`, naming the action ([Validation Middleware](#validation-middleware)) |
| Page | `_authenticated.tsx`, `useSyncTenantContextWithUrlAndAuthorizeRoute`, then `findFirstTenantContextThatCanOpenPath`: the nav item's `access` decides "can view"; on failure it falls back to the org (from a space), then user, then public context, else renders `Unauthorized` |
| Nav item | `access(permissions, context, page?)` on `NavItem`; the Sidebar hides items that fail it |
| Component | `canActOnRecordIfPresent(permissions, model, record, action)` / `permissions.check(model, record, action)` |

**Check:**

```typescript
import { canActOnRecordIfPresent } from '@template/ui/lib/canActOnRecordIfPresent';

const permissions = useAppStore((state) => state.permissions);
const canDelete = canActOnRecordIfPresent(permissions, 'organization', org, 'own');  // false when record is missing
```

**Visibility.** `Button` takes `show?: boolean | (() => boolean)` and `disabledText` (setting it disables the button and replaces its text):

```typescript
<Button show={canActOnRecordIfPresent(permissions, 'organization', org, 'own')}>Delete</Button>
```

**Nav access** (`apps/*/app/config/nav/features/*.ts`):

```typescript
export const settingsItem: NavItem = {
  label: 'Settings',
  path: '/settings',
  access: (permissions, context) => permissions.check(...permissionCheckTargetForTenantContext(context), 'read'),
  items: [
    {
      label: 'Auth Providers',
      path: '/authProviders',
      access: (permissions, context) =>
        !!context.organization && permissions.check(...permissionCheckTargetForTenantContext(context), 'own'),
    },
  ],
};
```

`permissionCheckTargetForTenantContext(context)` returns `[model, record]` for the current tenant context (organization, space, or the user).

**useCanActOnInquiry(inquiry, action, side)** fills the current context into the inquiry's source or target side, then checks `inquiryResourcePermission`.

---

### 4b. Code entries

- **Entitlement** `packages/db/prisma/schema/entitlement.prisma#Entitlement` model Entitlement {
- **EntitlementResourceModel** `packages/db/prisma/schema/entitlement.prisma#EntitlementResourceModel` The rebac resources: what an entitlement's actions apply to, and what it may anchor at.
- **EntitlementTargetModel** `packages/db/prisma/schema/entitlement.prisma#EntitlementTargetModel` enum EntitlementTargetModel {
- **validatePermission** `apps/api/src/middleware/validations/validatePermission.ts#validatePermission` export const validatePermission = makeMiddleware<Action>((action) => async (c, next) => {

### 4b. Code entries

- **registerFullDelegateTakesNoRoleOrEntitlementsHook** `apps/api/src/hooks/fullDelegate/hook.ts#registerFullDelegateTakesNoRoleOrEntitlementsHook` export const registerFullDelegateTakesNoRoleOrEntitlementsHook = () => {
- **installPermissionsFor** `apps/api/src/lib/permissions/userPermissions.ts#installPermissionsFor` export const installPermissionsFor = async (
- **fetchPermixForUser** `apps/api/src/lib/permissions/userPermissions.ts#fetchPermixForUser` export const fetchPermixForUser = async (userId: string): Promise<Permix | null> => {
- **organizationOwnerPermissions** `packages/permissions/src/roles/permissionsOfUser.ts#organizationOwnerPermissions` export const organizationOwnerPermissions = (organizationId: string): Permissions => [
- **spaceOwnerPermissions** `packages/permissions/src/roles/permissionsOfUser.ts#spaceOwnerPermissions` export const spaceOwnerPermissions = (spaceId: string): Permissions => [
- **permissionsOfUser** `packages/permissions/src/roles/permissionsOfUser.ts#permissionsOfUser` export const permissionsOfUser = (
- **narrowOwnerPermissionsToDelegate** `apps/api/src/lib/permissions/ownerPermissions.ts#narrowOwnerPermissionsToDelegate` export const narrowOwnerPermissionsToDelegate = (
- **fetchPermissionsOfDelegateOwner** `apps/api/src/lib/permissions/ownerPermissions.ts#fetchPermissionsOfDelegateOwner` export const fetchPermissionsOfDelegateOwner = async (
- **validateEntitlementGrants** `apps/api/src/lib/permissions/validateEntitlementGrants.ts#validateEntitlementGrants` export const validateEntitlementGrants = async (
- **registerValidateEntitlementLensHook** `apps/api/src/hooks/entitlementLens/hook.ts#registerValidateEntitlementLensHook` export const registerValidateEntitlementLensHook = () => {
- **validateEntitlementLens** `apps/api/src/lib/permissions/validateEntitlementLens.ts#validateEntitlementLens` export const validateEntitlementLens = (
- **LensProjection** `packages/permissions/src/lens/mergeProjections.ts#LensProjection` export type LensProjection<PathKey extends string = string> = {
- **MergedProjections** `packages/permissions/src/lens/mergeProjections.ts#MergedProjections` export type MergedProjections<PathKey extends string = string> = {
- **mergeProjections** `packages/permissions/src/lens/mergeProjections.ts#mergeProjections` export const mergeProjections = <PathKey extends string>(
- **pseudoRecordOfSubmodel** `apps/api/src/lib/permissions/pseudoRecordOfSubmodel.ts#pseudoRecordOfSubmodel` export const pseudoRecordOfSubmodel = (c: Context<AppEnv>): SubmodelPseudoRecord => {
- **validatePseudoRecordsPermission** `apps/api/src/lib/permissions/validatePseudoRecordsPermission.ts#validatePseudoRecordsPermission` export const validatePseudoRecordsPermission = async (

### 4b. Code entries

- **installPermissionsFromRequestContext** `apps/api/src/lib/context/installPermissionsFromRequestContext.ts#installPermissionsFromRequestContext` export const installPermissionsFromRequestContext = (c: Context<AppEnv>) =>

### 4a. Doc sections

- `docs/claude/DATABASE.md`: Entitlement

<!-- unit doc:docs/claude/DATABASE.md -->
**Source:** `docs/claude/DATABASE.md` § Entitlement

#### Entitlement

`packages/db/prisma/schema/entitlement.prisma`. One row per entitlement a member or delegate holds. The rules for granting and reading them are in [PERMISSIONS.md](PERMISSIONS.md#entitlements); this is the storage.

A row is a directed edge in the standard names ([NAMING.md](NAMING.md)):

| Column | Holds |
|---|---|
| `sourceModel`, `sourceId`, `sourcePath` | the **anchor**: the record the entitlement acts from, reached from the entitled record along `sourcePath`. `sourceModel` is any of the 17 rebac resources (`EntitlementResourceModel`), each with a typed FK (`sourceUserId`, `sourceOrganizationId`, …, `sourceWebhookSubscriptionId`, `sourceIntegrationResourceId`, `sourceProjectIntegrationResourceId`); a member anchor keys on its owner chain (`OrganizationUser` → `sourceOrganizationId` + `sourceUserId`, `SpaceUser` → `sourceOrganizationId` + `sourceSpaceId` + `sourceUserId`). |
| `sourceDeletedAt` | a copy of the anchor's `deletedAt`, stamped by `ruleReference:target` |
| `targetModel`, `targetId` | the **holder**: `Token`, `Integration`, `OrganizationUser` or `SpaceUser` (`EntitlementTargetModel`). A delegate by its id (`targetTokenId`, `targetIntegrationId`); a member by its owner chain (`targetOrganizationId` + `targetUserId`, plus `targetSpaceId` for a `SpaceUser`) |
| `resource` | the model the actions apply to (`EntitlementResourceModel`) |
| `actions` | `String[]`, the actions held, GIN-indexed |
| `where` | `Json?`, a json-rules condition over the entitled record that never holds on a missing value ([PERMISSIONS.md](PERMISSIONS.md#what-a-rule-may-exclude)) |
| `lens` | `Json?`, a json-rules lens narrowing: what the holder sees of what the grant reaches (records and their shape). One per grant: an equal row with a new lens replaces the held one ([building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)) |
| `deletedAt` | the row's tombstone |

- **No grantor column.** The grantor is the target's owner, re-walked live by the permissions library.
- **Both ends are dual-polymorphic** (`dualPolymorphismId`) (`sourceId`, `targetId`, from the typed FK on create), as on `RuleReference`. The enums store model names, and the API reads and writes the rows as stored: a writer gives `EntitlementInput` (`resource`, `actions: string[]`, `where?`, `sourceModel`, `sourceId`, `sourcePath?`, `lens?`) and `toEntitlementCreateData(inputs, holder, anchors)` (`packages/db/src/entitlements`) fills in each arm's keys off rows the writer already holds: the holder as read, and the anchors from `fetchEntitlementAnchors` (one read per anchor model, tombstones included). It copies each anchor's `deletedAt` into `sourceDeletedAt`, so a row written on a tombstoned anchor (a factory, a hook; the grant check refuses one on the route) is born stamped. The writer refuses an anchor that does not exist with a 422 (`missingAnchors`). Arm keys come from `polymorphicArmKeys` (`packages/db/src/utils/polymorphicArmKeys.ts`). The library's entry shape (`resource: 'db:Integration'`, `anchor: { resource, id, path? }`, actions as a map) exists only at the permissions boundary: `toEntitlementEntry`, `toEntitlementInput` and `entitlementEntriesOfHolder` in `@template/permissions` (`packages/permissions/src/entitlementRows.ts`).
- **A member arm carries the member's whole owner chain** (Aron, 2026-11-11), as `Inquiry`'s and the owner axes' do. Why: the row then carries its tenant, so tenant filters and the audit hook read it, and a space transfer re-keys a moved member's rows by `ON UPDATE CASCADE` with the member ([Foreign Keys](#foreign-keys), the `spaceKeyColumns` test). A composite arm holds no single id, so its `sourceId` / `targetId` is the member's id as the writer gives it, and `dualPolymorphismIdConflicts` requires every key beside it. The keys of an `OrganizationUser` arm are a prefix of a `SpaceUser` arm's, so the relation `OrganizationUser.targetEntitlements` also reaches the member's `SpaceUser` rows: a holder read names its model (`includeTargetEntitlements(model)`), and the soft-delete cascade keeps each relation to its own arm (`childRelations`, the `arm` discriminator).
- **The target owns the row.** Target FKs cascade at the database; `softDeleteCascade` tombstones a target's rows with it and revives them with it. A target that never revives (a `Token`, `SKIP_REVIVE`) keeps its rows dead.
- **The source only names the row.** Source FKs are `onDelete: SetNull`, and every source relation is in `CASCADE_EXEMPT`: an anchor's tombstone lands in `sourceDeletedAt`, and a hard-deleted anchor (a `Flow` or `WebhookSubscription`, which have no `deletedAt`) nulls the typed FK and leaves `sourceId` naming what went. The polymorphism rule on a dual-polymorphic axis accepts that state (FK null, plain id set), so the row can still be tombstoned with its target; a create must set the FK, never the plain id alone (`dualPolymorphismIdConflicts`).
- **Audited and soft-deleted** (`AUDIT_ENABLED_MODELS`): every created and every removed row is its own audit entry. Rows are immutable (`immutableFields` refuses a change to any column but the tombstones); a change is a removal plus a create.
- **Indexes.** (target) is a full index: not-deleted reads filter `deletedAt` on it, and the audit history read joins a target's tombstoned rows through it. One full index costs less than a partial one plus a full one. The alternative was filtering the history through each arm's own key column, but a member arm would then need its owner chain read first. (source) and (resource) are partial on not-deleted rows (`deletedAt IS NULL`). Tombstones are kept, never purged.
- **Its `where` is a rule surface.** `Entitlement` is a `RuleReference` source (the `ruleReference` hook, [HOOKS.md](HOOKS.md#application-hooks)), so the rows a `where` names by id get edges.

- **A set-null arm keeps a dual polymorphism id (CI rule `set-null-arm-requires-dual-polymorphism-id`).** Any relation on a false-polymorphic axis with `onDelete: SetNull`, to a model that can be hard-deleted, requires that axis to be registered with a `dualPolymorphismId` plain id column in `packages/db/src/registries/falsePolymorphism.ts` (as Entitlement's `sourceId`, AuditLog's `subjectId`); `Cascade` arms are exempt, since their row goes with the target, and so are relations to a soft-delete model (`registries/softDeleteModels.ts`), which is never hard-deleted, so SetNull never fires (CommunicationLog's senders). Why: when the target is hard-deleted, SetNull nulls the typed key, and without a plain id the row no longer says what it pointed at; the required-FK rule (`requiredForeignKey`, `apps/api/src/hooks/falsePolymorphism/toRules.ts`) accepts that plain id in the key's place, so the row stays valid and can still be tombstoned with its target.

Why a table and not the JSON column the holders had: "who holds what on this record?" becomes a query, and each grant and revocation is audited on its own.

##### Tokens

A `Token` is soft-deleted and audited, and never revived (`SKIP_REVIVE`; it is no longer in `HARD_DELETE_ON_TOMBSTONE`). Revoking (`DELETE /token/:id`) and `redactUser` tombstone it; a tombstoned token is not found at sign-in. It tombstones with its owner (user, member, tenant or integration) and stays dead when the owner is revived, and so do its entitlement rows. Why: once a token's grants are audited rows, they should stay explainable after it dies, and a revived token would re-grant access nobody decided on now.

##### Inquiries and rule references

When a party of an inquiry (source or target, each kind) is soft-deleted, its open inquiries (not approved, denied or canceled) are canceled in the same cascade: `status: canceled`, never tombstoned (`CLOSE_ON_PARENT_DELETE`, `apps/api/src/hooks/softDeleteCascade/closeOnParentDelete.ts`). Every inquiry stays not-deleted as the record, so the side still there sees its request canceled instead of missing, and the party shows as deleted. Reviving the party leaves a canceled inquiry canceled. No party can be hard-deleted: every party model is soft-delete (`preventHardDelete`), and `validateDeleteBehavior` refuses at boot a closed model with a hard-deletable parent; a party that had to be hard-deleted would be named by a true-polymorphic pair (model + id, as `RuleReference` targets are), not a foreign key. Why: an inquiry whose party is gone can no longer be answered, and the record of it should not vanish (Aron, 2026-11-16, 2026-11-17). `RuleReference` gained `Entitlement` as a source and 12 more target models (`User`, `OrganizationUser`, `SpaceUser`, `Integration`, `Project`, `Token`, `Contact`, `SegmentMember`, `Inquiry`, `Flow`, `AuthProvider`, `WebhookSubscription`), so an entitlement's `where` naming any rebac resource by id has a target column. The email lens declares an id source for every referenceable model (`emailLens.ts`, labelled by `name` where the model has one), so the widening reaches email rules too: an email rule naming a recipient by id (`recipient.id equals …`) is now a `User` reference, gets an edge, and must name a not-deleted row when saved.

### 4b. Code entries

- **validateSubmodelPermission** `apps/api/src/middleware/validations/validateSubmodelPermission.ts#validateSubmodelPermission` export const validateSubmodelPermission =

### 4b. Code entries

- **EntitlementFields** `packages/permissions/src/entitlementRows.ts#EntitlementFields` A row as stored, written, or serialized to a client: what the transformer reads.
- **ENTITLEMENT_RESOURCE_MODELS** `packages/permissions/src/entitlementRows.ts#ENTITLEMENT_RESOURCE_MODELS` const ENTITLEMENT_RESOURCE_MODELS = new Set<string>(Object.values(EntitlementResourceModel));
- **isEntitlementResourceModel** `packages/permissions/src/entitlementRows.ts#isEntitlementResourceModel` export const isEntitlementResourceModel = (model: string): model is EntitlementResourceModel =>
- **toEntitlementEntry** `packages/permissions/src/entitlementRows.ts#toEntitlementEntry` A row as the library reads it: no path or where when the row has none, actions as a map.
- **isSameEntitlement** `packages/permissions/src/entitlementRows.ts#isSameEntitlement` Two rows grant the same thing: same resource, anchor and path, `where` and actions. A lens is not part of it.
- **toEntitlementInput** `packages/permissions/src/entitlementRows.ts#toEntitlementInput` An entry the library hands back (a self-grant), as the row a writer stores: held actions only.
- **grantsBelow** `packages/permissions/src/entitlementRows.ts#grantsBelow` const grantsBelow = (row: EntitlementFields): boolean => row.where == null && row.lens == null;
- **entitlementEntriesOfHolder** `packages/permissions/src/entitlementRows.ts#entitlementEntriesOfHolder` The well-formed entries a holder's not-deleted rows grant, for the library's checks; a row nothing narrows grants below its record.

### 4a. Doc sections

- `docs/claude/PERMISSIONS.md`: Overview; The Model; Roles; Full and delegateFull; Resolution at Read Time; Entitlements; Permix; Space Permissions; Validation Middleware; Frontend Checks

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Overview

#### Overview

The permission system is the rebac schema (`packages/permissions/src/rebac/schema.ts`) plus the check engine of `@inixiative/permissions`. A request installs what its principal holds into a permix (a table of grants plus entitlements), and every decision is `check(permix, model, record, action)` on a hydrated record, or on a pseudo record when the row does not exist yet.

| Layer | Where it lives | What it says |
|---|---|---|
| Platform role | `User.platformRole` | `superadmin` passes every check |
| Tenant role | `OrganizationUser.role`, `SpaceUser.role` | what a member holds at its organization or space |
| Delegate permissions | `role` and `full` on `Token` and `Integration`, plus their entitlement rows | how much of its owner a delegate holds |
| Entitlements | rows of the `Entitlement` table, one per grant, targeted at a member or a delegate | named grants beyond a role, given by hand |

The rest of this doc follows one cast through every section:

| Name | What it is |
|---|---|
| U1 | a user |
| O1 | an organization |
| S1 | a space under O1 |
| M1 | U1's member row in O1 (`OrganizationUser`, role `member`) |
| SM1 | U1's member row in S1 (`SpaceUser`) |
| M2 | another user's member row in O1, role `owner` (the owner of O1) |
| M3 | another user's member row in O1, role `admin` (an admin of O1) |
| I1 | an integration owned by M1 (`ownerModel: OrganizationUser`) |
| IO | an integration owned by O1 (`ownerModel: Organization`) |
| T | a token; which owner it has is said each time |

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § The Model

#### The Model

##### Vocabulary

One word per party, used in code and prose alike. Names in code are composed of these words.

| Word | Means |
|---|---|
| **user** | the `User` row: a person's account. Only a user is ever superadmin. |
| **tenant** | an organization or a space. A space is a sub-tenancy of its organization. |
| **member** | the row joining a user to a tenant (`OrganizationUser`, `SpaceUser`). The only place a person's role at a tenant is stored. |
| **JWT** / **token** | how a request authenticates. A JWT (or a superadmin's spoof) is the user; a token is a `Token` row. |
| **actor** | who is acting this request: `{ model: 'User' \| 'Token', record }` |
| **owner** | the row a token or integration belongs to (its `ownerModel`): a user, a member, a tenant, or (for a token) an integration |
| **delegate** | a token or an integration |
| **permissions** | a principal's authority — a delegate's `{ role, full, entitlements }`, a member's tenant role, or an explicit per-record grant (`ArtifactPermission`) |
| **access** | a resource's audience settings (`readAccess`: `private \| tenant \| public`; `operateAccess`: `private \| tenant`, plus `inherit` on `ArtifactPlacement`) — the resource-side mirror of permissions; controls who can read or operate a record without an explicit grant |
| **entitlement** | a named grant `{ resource, anchor: { resource, id, path? }, where?, actions }`, stored as one `Entitlement` row whose **source** is the anchor and whose **target** is the holder ([Entitlements](#entitlements)) |
| **member self-grant** | the entitlement every member row carries to `operate` on itself, backed by its user ([The Member Self-Grant](#the-member-self-grant)) |
| **delegateFull** | the person-only action on an owner that lets you set `full` on its delegate ([Full and delegateFull](#full-and-delegatefull)) |
| **anchor** | the record an entitlement acts from, reached from the entitled record along `path` |
| **pseudo record** | the would-be row a create, a collection action or a grant is checked on |
| **me** | the user when the actor is a user, or a User-owned token's user (`actingUser(c)`) |

##### Tenants and Members

Things belong to a user (U1's own integrations, tokens, contacts) or to a tenant (O1's integrations, S1's tokens). A user reaches a tenant only through a member row: M1 gives U1 the role `member` at O1, SM1 gives U1 a role at S1. The member's role is installed as one grant on the tenant (`permissionEntryForOrganizationRole`, `permissionEntryForSpaceRole`): `owner` holds `own`, `admin` `manage`, `member` `operate`, `viewer` `read`. A space's `own` comes from its organization's `own`, and nothing else crosses: the owner of O1 owns S1, an admin of O1 holds nothing at S1 unless it has its own member row there.

##### Delegates

A delegate acts for its owner and never holds more than its owner. Its permissions are three separate things:

- **`role`** is a narrowing of the tenant. It caps what the owner holds at the tenant: a member-role token on M1 holds O1 at `member` or less, live. It says nothing about the owner itself: a role token on M1 does not act as M1.
- **`entitlements`** are given by hand and only by hand: `Entitlement` rows targeted at the delegate. A delegate never inherits its owner's entitlements; each one it holds was written on it, and holds only while the owner still allows it.
- **`full`** is the owner's permissions, whole and in sync: role, entitlements and the owner's own identity, as they are on every request. It is not a permission in the schema; it is resolved when permissions are installed.

`full` takes no role and no entitlements. A delegate that is not `full`, with no role and no entitlements, holds nothing; it is not refused (silence never widens: the library's `delegate` installs the role's ceiling and the entitlement rows, and both are empty).

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Roles

#### Roles

##### PlatformRole

```prisma
enum PlatformRole {
  user        // Default - normal user
  superadmin  // Bypasses all permission checks
}
```

Superadmins:
- pass every `check` (`permix.setSuperadmin(true)`), on any credential;
- can access admin routes, and only there see soft-deleted rows (the admin router runs inside `db.withDeleted`);
- can spoof other users.

##### Role

```prisma
enum Role {
  owner
  admin
  member
  viewer
}
```

The same enum is the role of a member at its tenant and the role of a delegate.

##### Role Hierarchy

```typescript
// packages/permissions/src/roles/shared.ts
export const roleHierarchy = ['viewer', 'member', 'admin', 'owner'] as const;
```

`roleToStandardAction(role)` maps a role to the one standard action it names: `owner` is `own`, `admin` is `manage`, `member` is `operate`, `viewer` is `read`. The library's `capAtRole(schema, entry, ceiling)` keeps an entry at a ceiling, the role's standard action: every action on the entry's resource that the ceiling reaches by pure delegation and the entry holds or implies ([building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md)).

```typescript
// packages/permissions/src/roles/organization.ts
export const organizationRoles = {
  owner: { organization: { own: true } },
  admin: { organization: { manage: true } },
  member: { organization: { operate: true } },
  viewer: { organization: { read: true } },
} as const;
```

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Full and delegateFull

#### Full and delegateFull

##### What Full Is

`full` makes a delegate its owner: the owner's permissions are installed unchanged, on every request (`narrowOwnerPermissionsToDelegate` returns `owner` as is). Writing `full` clears the delegate's role before the write and tombstones its not-deleted entitlement rows after it (the `fullDelegate` hook, `apps/api/src/hooks/fullDelegate/hook.ts`); the same hook refuses any `Entitlement` row created for a `full` delegate (422), through the writer or not. The schema never reads `full`, on the record or on the actor (CI rule `rebac-schema-never-reads-full`).

##### Who May Set It

Setting `full` is the action `delegateFull` on the delegate's owner. `validateFullGrant` (`apps/api/src/lib/permissions/validateFullGrant.ts`) is one check:

```typescript
check(writer, model, delegate, {
  rel: toAccessor(delegate.ownerModel as string),
  action: 'delegateFull',
});
```

`delegateFull` is person-only on every model that has it:

| Delegate's owner | `delegateFull` held by |
|---|---|
| a user (U1) | U1 (`own` on U1) |
| a member (M1, SM1) | the member's user (`operate` on the row) |
| a user's integration | that user |
| a member's integration (I1) | the member's user (`operate` on M1) |
| a tenant's integration (IO) | the tenant's owner (`own` on O1) |
| a tenant (O1, S1) | nobody: `db:Organization` and `db:Space` have no `delegateFull` |

So U1 mints a full token on M1 and makes I1 full; the owner of O1 mints a full token on IO and an admin does not; nobody makes O1's own token or IO itself full; a token never sets `full`, even one holding everything its user holds (`packages/permissions/src/rebac/delegateFull.test.ts`). A refusal is 403.

##### The Backstop Rules

`fullDelegateRules` (`apps/api/src/hooks/rules/fullDelegateRules.ts`, enforced on every write by the rules hook through `RulesRegistry`) states where `full` may sit, on the row's own columns:

- `full` takes no role;
- an integration is `full` only when owned by a User, OrganizationUser or SpaceUser;
- a token is `full` only when owned by a User, OrganizationUser, SpaceUser or Integration.

A delegate that is not `full` and has no role and no entitlements is not refused, on any write or at sign-in: it holds nothing, because the library treats an empty delegate as the empty permissions (`@inixiative/permissions` README, "Silence never widens"). Taking the role off, or removing the last entitlement row, leaves such a delegate. A member row always has a role.

`validateFullGrant` answers first on API writes, so a person is refused with 403. The rules catch what never goes through it: a superadmin (who passes every check, `delegateFull` included) and writes outside the API (seeds, jobs, scripts). They refuse with 422.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Resolution at Read Time

#### Resolution at Read Time

##### Hydration

`hydrate(accessor, record)` and `hydrateMany(accessor, records)` (`packages/db/src/hydrate/hydrate.ts`) wrap the library's `makeHydrator` over the Prisma field map (`mapName: 'db'`, the same field map the checks walk; one hydrator per field map), loading each layer's parents in batch via `loadMany` → `fetchCachedRecordsWithTargetEntitlements` (backed by `fetchManyThroughCache` — one Redis `MGET`, per-key single-flight locks with post-lock recheck + generation capture, one `findMany` per key shape inside `auditActorContext.withoutDeleted`, lock-and-generation-fenced `publishComputed`, and contested keys delegated to `fetchThroughRedisWithSingleFlight`; transactional `db.cacheOverlay()` batches run through `fetchManyThroughTransactionCacheOverlay`, and only single-key loads delegate to `fetchThroughCache`). It follows every to-one relation that owns its foreign key, by every column of a composite key, and on a polymorphic record every relation whose columns are set. It owns those relations: a value the caller put under a to-one relation is dropped unless the hydrator loaded it, so attach a hand-made relation after hydrating. A list is left as given unless it is declared `down` ([Crossing a List](#crossing-a-list-down)). A relation tagged `/// @permissions(hydrate: false)` in the Prisma schema is not followed, and an edge back to a record already on the path is cut. Every load computes inside `db.withoutDeleted`, so a check run inside a `db.withDeleted` block never sees a tombstoned member, organization or integration. `fetchCachedRecordWithTargetEntitlements` / `fetchCachedRecordsWithTargetEntitlements` load a `Token`, `Integration`, `OrganizationUser` or `SpaceUser` with its not-deleted entitlement rows (`includeTargetEntitlements(model)`, ordered by `createdAt`, `id`) and any `@permissions(down: [...])` lists, and cache them under one key shape. `fetchUserWithRelations` and `fetchTokenContext` read the same way. The rows turn into the library's entries at check time, where a holder is handed to the library (`entitlementEntriesOfHolder` in `@template/permissions`, which also prunes them with `wellFormedEntitlements`). A write to an `Entitlement` row clears its target's cache keys (its parent edge, [HOOKS.md](HOOKS.md#parent-edges)), so a revoked row is gone on the very next request.

##### installPermissionsFor

One builder fills a permix for whoever acts: `installPermissionsFor(permix, { user, token, organizationUsers, spaceUsers })` (`apps/api/src/lib/permissions/userPermissions.ts`). It resets the permix, sets the actor (the token if there is one, else the user) and the superadmin bypass from the user's platform role, then installs:

- no token (JWT or spoof): `permissionsOfUser(user.id, organizationUsers, spaceUsers)`;
- a token: `narrowOwnerPermissionsToDelegate(token, owner)`, where `owner` is those same permissions for a User-owned token and `fetchPermissionsOfDelegateOwner(token)` otherwise.

`installPermissionsFromRequestContext(c)` (`apps/api/src/lib/context/installPermissionsFromRequestContext.ts`) is the request's call. For a user who is not the requester (a job acting as a user), `fetchPermixForUser(userId)` builds the same permix on a fresh instance, or returns `null` when the user does not exist.

##### permissionsOfUser

`permissionsOfUser(userId, members, spaceMembers)` (`packages/permissions/src/roles/permissionsOfUser.ts`, shared by the API and the UI) returns the permissions to install, as the library's `Permissions` (groups of entries; a group with an `owner` is entitlements backed by that owner):

1. one group with the user's own entry (`own` on the user, when a user id is given) and one role entry per member row;
2. per member row, its well-formed stored entitlements, split in two: the member self-grant, owned by the member's user, and the rest, owned by the tenant's owner.

The library's `applyPermissions` sets each group up with its owner, so an owned entitlement holds only while that owner allows it on the record.

##### fetchPermissionsOfDelegateOwner

`fetchPermissionsOfDelegateOwner(delegated)` (`apps/api/src/lib/permissions/ownerPermissions.ts`) builds the owner's permissions from the owner model:

| Owner model | Owner's permissions |
|---|---|
| `User` | `permissionsOfUser` for the user: the user entry, every member row and its entitlements |
| `OrganizationUser` / `SpaceUser` | `permissionsOfUser` for that one member row: its role at the tenant, its self-grant (owned by its user) and its other entitlements (owned by the tenant) |
| `Organization` / `Space` | `own` on the tenant: `organizationOwnerPermissions(organizationId)` / `spaceOwnerPermissions(spaceId)` (`packages/permissions/src/roles/permissionsOfUser.ts`) |
| `Integration` | `narrowOwnerPermissionsToDelegate(integration, fetchPermissionsOfDelegateOwner(integration))`: the integration's own permissions over its owner |

The permissions are read from the database on every request, so demote M1 and its tokens lose it on the next request.

##### narrowOwnerPermissionsToDelegate

The library's `delegate` resolves a delegate from its owner's permissions; the template maps the row onto it:

```typescript
export const narrowOwnerPermissionsToDelegate = (delegated, owner) =>
  delegate(schemaMap, owner, {
    full: delegated.full,
    ceiling: delegated.role ? roleToStandardAction(delegated.role) : undefined,
    entitlements: wellFormedEntitlements(delegated.entitlements),
  });
```

- **`full`**: the owner's permissions, whole: its role entries, its entitlements, the member self-grant.
- **`role`**: only the owner's groups that have no owner of their own (role entries, the user entry), each entry capped at the role's standard action (`capAtRole`). Every owned group (entitlements, the self-grant) is dropped.
- **`entitlements`**: installed with the owner's permissions as owner: each holds only while the owner allows it on that record.

A token or integration that is not `full`, has no role and has nothing left after pruning is signed out (401) at sign-in (`fetchTokenContext`), by the same condition that refuses it on write.

##### A Token on a Member Row

A token on M1 acts as M1 only if it holds `operate` on M1:

| Token on M1 | Holds | At O1 | As M1 |
|---|---|---|---|
| `full` | M1's permissions whole, self-grant included | M1's role | yes |
| role `member`, no entitlements | O1 capped at `member` | `operate` | no: it is U1's personal org token |
| role `viewer`, given `{ resource: 'db:OrganizationUser', anchor: { resource: 'db:OrganizationUser', id: M1 }, actions: { operate: true } }` | O1 at `read`, plus `operate` on M1 | `read` | yes |

Acting as M1 is the entitlement, not the role: the viewer-role token given `operate` on M1 manages I1, the owner-role token without it does nothing on I1 (`integrationsUnderOrganization.test.ts`, "a token on your member row acts as you only if it holds operate on the row"). Neither reaches SM1's things or another member's.

A token owned by U1 caps U1's permissions at its role, U1's own entry included. At `admin` or above it keeps `manage` on U1, and every one of U1's member rows walks `operate` to `manage` on U1, so it acts as each of U1's members. A `member` or `viewer` User token holds at most `operate` on U1 and acts as none.

##### Worked Example: I1

I1 is owned by M1. Each row is one actor; the statuses are what the routes return (`GET` checks `read`, `PATCH` checks `manage`, `DELETE` checks `delete`):

| Actor | `GET /integration/I1` | `PATCH /integration/I1` `{ name }` | `DELETE /integration/I1` |
|---|---|---|---|
| U1 (JWT) | 200 | 200 | 204 |
| T on M1, `full` | 200 | 200 | 204 |
| T on M1, role `member` | 403 | 403 | 403 |
| T on M1, role `member`, given `operate` on M1 | 200 | 200 | 204 |
| T owned by U1, `full` | 200 | 200 | 204 |
| the owner of O1 (JWT) | 200 | 403 | 204 |
| an admin of O1 (JWT) | 403 | 403 | 403 |
| another member of O1 (JWT) | 403 | 403 | 403 |
| a superadmin | 200 | 200 | 204 |

A `PATCH` that sets `role` or `full` also runs the role check below on I1 as it is and as it will be.

##### A Token Never Exceeds Its Owner

A viewer member's token naming `manage` on O1 reads it and does not manage it; an admin's owner-role token manages and does not own; a space is reached exactly as far as the member reaches its organization; a member-role token on M1 minted with role `owner` holds `operate` at O1. Situations: `apps/api/src/lib/permissions/tokenNeverExceedsOwner.test.ts`, `delegatePermissions.test.ts`, `memberTokenGrants.test.ts`.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Entitlements

#### Entitlements

Grants beyond a role. Each is one row of the `Entitlement` table (`packages/db/prisma/schema/entitlement.prisma`, [DATABASE.md](DATABASE.md#entitlement)): its **source** is the anchor (`sourceModel`, `sourceId`, `sourcePath`), its **target** the holder (a `Token`, `Integration`, `OrganizationUser` or `SpaceUser`), `resource` the model its `actions` apply to, `where` a json-rules condition that never holds on a missing value ([What a Rule May Exclude](#what-a-rule-may-exclude)). The grantor is never a column: it is the target's owner, re-walked live. The API speaks rows: a write takes `EntitlementInput` rows (`entitlementInputSchema`: `resource`, `actions: string[]`, `where?`, `sourceModel`, `sourceId`, `sourcePath?`), and every read of a token, integration or member row (single reads, list reads and `/me`) includes its not-deleted rows as stored under `targetEntitlements` (`EntitlementScalarSchema`). The library keeps its own words, and one small transformer in `@template/permissions` (`packages/permissions/src/entitlementRows.ts`) moves between the two only where a holder meets the library: `toEntitlementEntry` turns a row into the entry `{ resource, anchor: { resource, id, path? }, where?, actions }`, with no `path` or `where` when the row has none and `actions` as a map; `toEntitlementInput` turns an entry the library hands back (a self-grant) into a row; `entitlementEntriesOfHolder(holder)` gives the well-formed entries a holder's rows grant (`wellFormedEntitlements`, by the library's `entitlementProblem`, dropping entries another one covers). Its callers are `narrowOwnerPermissionsToDelegate` / `fetchPermissionsOfDelegateOwner`, `permissionsOfUser`, `changeEntitlements` (validation and coverage) and the `memberSelfGrant` hook. Why rows: "who holds what on this record?" is a query, and every grant and revocation is its own audit entry. How to write one: [building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md).

##### How Entitlements Are Applied

An entitlement applies to a record when all three hold:

- **its anchor is reached along its path**, each polymorphic step being a kind that carries the step's keys;
- **its `where` holds** on the record (a null check takes an `exists` on its row's key beside it: `all: [id exists, role equals null]`);
- **its owner still allows the action** on that record through the normal walk, so a grant never outlives or outreaches whoever backs it.

The action is checked on the record, never asked of the anchor. Who backs it: for a delegate, its owner's permissions; for a member row, the tenant's owner, except the member self-grant, backed by the member's user.

##### What a Rule May Exclude

A schema action, a record's `permissionRules`, a tenant's `tenantPermissionRules` and an entitlement `where` may carry a guarded exclusion: a literal `notEquals` or `notIn` beside a plain `exists` on the same field, in the outer `all` of the same condition:

```ts
{ all: [
  { field: 'label', operator: 'exists' },
  { field: 'label', operator: 'notIn', value: ['payroll', 'legal'] },
] }
```

- **Why the `exists`:** an exclusion alone passes on a record whose field is null or missing. With it, "everything but payroll" leaves a contact with no label closed. Any other negation is refused (422), an exclusion through a relation (`organization.name`) or on an `actor:` field included.
- **It narrows its own grant and revokes nothing.** Rules and entitlements add up, so a role or another grant can still open what this one leaves out. To narrow an entitlement a holder already has, [replace it](#changing-entitlements); adding the narrower one beside it changes nothing.
- **It names no tenant.** A tenant rule is cut to that tenant's records by `scopeRuleToTenant`, an entitlement by its anchor. A schema action has only what it writes.
- **It proves nothing when granting.** `ownerModel notIn [Space, …]` still counts as reaching every kind, so a writer who may grant only the organization's own names it: `ownerModel equals 'Organization'`.
- Literals are compared by case: `Payroll` is not `payroll`. Prefer `in` when a new value should start closed.

One check decides, the library's: `validateActionRule` for rules and `entitlementProblem` for a `where`, in the writer (`validateEntitlementGrants`) and when a request is asked.

##### Changing Entitlements

Entitlements are read on their holder (every read of a token, integration or member row includes `targetEntitlements`; there is no list route of their own) and change only through the holder's `entitlements` sub-resource, never through a record update, and every change goes through one writer, `changeEntitlements` (`apps/api/src/lib/permissions/changeEntitlements.ts`), inside `db.txn()` and the holder's `entitlements` owner lock:

| Route | Body | Answer |
|---|---|---|
| `POST /{token,integration,organizationUser,spaceUser}/:id/entitlements` | a JSON array of `EntitlementInput` rows | 201, every not-deleted row the holder now holds, as stored |
| `DELETE /{token,integration,organizationUser,spaceUser}/:id/entitlements` | a JSON array of `Entitlement` row ids | 204 |

- The writer must be able to change the holder:

  | Holder | Adding | Removing |
  |---|---|---|
  | a member row | `changeEntitlements` at the route | `changeEntitlements` at the route |
  | a token | `manage` at the route, then `validateTokenWrite` | `delete` at the route |
  | an integration | `manage` at the route, then `validateIntegrationRole` | the same |

  An approved request has no such route. Its `resolve` level in `INQUIRY_TYPES` takes the route's place (`delete` on a token, `manage` on an integration), and `validateEntitlementWriter` runs the add checks (`validateTokenWrite`, `validateIntegrationRole`).
- A create-many or delete-many body with no rows is 422.
- The holder check only decides whether the writer may change this holder. Every added entry still goes through the grant check, inside the `changeEntitlements` service, whoever calls it: a writer gives only what it holds (`memberEntitlementActions.test.ts`). A removed row gets no grant check, whatever became of its anchor. A removal names not-deleted rows the holder holds; any other id is 404 and nothing changes.
- An added entry already covered (`coversEntitlement`) by a row the holder holds with no lens or the same lens is skipped. A held row equal to an added entry but for its lens (no lens counts as one) is replaced: it is removed, and the entry is added unless another held row covers it. One grant holds one lens ([the lens](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)). Of equal entries in one write, the last is written.
- Rows are immutable (`immutableFields` refuses a change to any column but the tombstones): a change is a removal plus a grant. A removal is a soft delete, audited per row, as is every created row.
- **To narrow a held entitlement, remove it and grant the narrower one in one transaction.** A `changeEntitlements` request carries both, as `{ add, remove }`. On the routes, send the `DELETE` and then the `POST` in one [`transactionAll` batch](./BATCH.md#transactionall): the holder never has both or neither, and a refused grant keeps the old row. Remove first: a new entry that only drops an action is covered by the held row, so it is skipped, and removing that row afterwards leaves nothing.
- A member's self-grant can't be removed ([The Member Self-Grant](#the-member-self-grant)); a `full` holder takes none. A holder left with no rows holds nothing ([The Backstop Rules](#the-backstop-rules)).
- The create body of a token or an integration may carry `entitlements`; they are written by the same writer in the same transaction as the row.
- The `entitlement-writer-only` CI rule holds the one-writer line above: a write outside `changeEntitlements` fails, nested writes and `delegate('Entitlement')` included ([SCRIPTS.md § CI Rule Scripts](./SCRIPTS.md#ci-rule-scripts)). A gap in the check is fixed inside the writer, never beside it.

##### The Path Names the Anchor and the Axis; the Where Narrows

A polymorphic record carries the ids of everything above it: S1's integration has `organizationId`, I1 has `organizationId` and `userId`. The path names the anchor and the polymorphic axis; the polymorphism registry (`packages/db/src/registries/falsePolymorphism.ts`, passed to the library in `schemaMap`) says which kinds on that axis carry the relation's keys, and an entitlement reaches every one of them. The `where` narrows the kinds.

| Path from an integration | Kinds reached |
|---|---|
| `organization` | the organization's, its spaces', its members', its space members' |
| `space.organization` | its spaces' and space members' |
| `organizationUser.organization` | its members' (including as space members) |
| `user` | the user's, and the user's members' (narrow with `where ownerModel = User`) |

Sides are separate axes: `targetOrganization` reaches what O1 (or its members) received, never what it sent. A self anchor (the entitled record itself) has no path. Only the anchor's id is fixed: a record that moves within the anchor stays reached, one that moves out stops.

##### Lenses Keep `id`; Paths Merge by `id`

A holder can be admitted along several delegation paths, each with its own lens (a `where` on the rows, picks and omits on their shape). The holder gets the union of what every path gives, the chimera (Aron, 2026-11-14): each object comes back through every path whose filter admits it, and the projections are merged object by object. Why: extra access from a second grantor has to reach the holder; taking one path's lens, or the intersection, drops what the second grantor gave.

- **A lens never removes `id`.** The `entitlementLens` hook (`apps/api/src/hooks/entitlementLens/hook.ts`), before every `Entitlement` create, runs `validateEntitlementLens` (`apps/api/src/lib/permissions/validateEntitlementLens.ts`). The lens must be a json-rules narrowing over the resource's base lens (`validateNarrowing`; a malformed one is a 422). The base lens comes from a resolver the validator takes (`baseLensOf`, default `lensFor`); an app whose entitlement resources are not all Prisma models passes its own, and a resource the resolver has no base lens for takes no lens (422). No visit it shows may hide `id` on a model whose field map has one (`lensPathsThatDropId`, `packages/permissions/src/lens`, over `projectLens`), and neither may a `mapDefaults` model narrowing, wherever its model is visited. It refuses rather than adding `id`, so a stored lens always says what it shows. Rows are immutable (`immutableFields` refuses a `lens` change), so create is the only way in, and every writer (`changeEntitlements`, factories, a direct create) passes the hook. The rule is template's (and Kingdom's), not json-rules': the `id` convention is ours. Why: with `id` always present, every projection can be matched object by object, and the guard sits once, on the row.
- **`mergeProjections(sourceRows, projections)`** (`packages/permissions/src/lens/mergeProjections.ts`) takes the source rows and each path's `projectRows` output over them, with the path's lens and key. Objects with one `id` become one object holding every key any path kept; a to-one is merged recursively, and every to-many list is merged by its items' `id`, recursively, never by position. A relation present in one projection beats one missing or `null` in another (`projectRows` turns a to-one its filter hides into `null`). Scalars and Json kept by two paths must be equal, and an object without `id` in a model that has one throws. Every list, the root included, follows the source rows' order, so a database `orderBy` and a cursor survive the merge and nothing depends on the order the paths are given in; the result shares no object with its inputs. Why: a plain deep merge pairs list items by index and invents rows (one item's field glued onto another's `id`), and lets a hidden `null` overwrite a shown to-one depending on order.
- **Attribution, not billing.** `attribution` names every path that admitted at least one object in the result. Each is noted as used and never charged; only the routed path's budget is charged, so there is no superset or subset calculation. A path out of budget does not admit (Aron, 2026-11-14: "It's treated as if it doesn't exist"), so the caller leaves it out before projecting, the same as a revoked one. Why: attribution answers who was involved without one provider call becoming several charges.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Permix

#### Permix

Permix is the permission checker. Each request gets a fresh instance via `prepareRequestMiddleware`.

- `permix.setup(entries, { replace?, owner? })` installs entries: a grant `{ resource, id?, actions }` or an entitlement `{ resource, anchor, where?, actions }`. Entries installed with an `owner` permix hold an action only while that owner still allows it on the record.
- `permix.setActor(actor)` / `permix.getActor()` set and read who is acting.
- `permix.setSuperadmin(value)` turns on the bypass; `installPermissionsFor` sets it from `isSuperadmin(actingUser(c))`.

The engine is `@inixiative/permissions`; `createPermissions` in `packages/permissions/src/client.ts` types it with the app's actions and actor. A check is always `check(permix, model, record, action)` from `@template/permissions/rebac` on a hydrated record. `check` is `makeCheck(schemaMap)`: the map is bound once, in `packages/permissions/src/rebac/check.ts`, and a test with its own rules makes its own with `makeCheck(itsMap)`. The last argument is an action of the schema or a rule given on the spot.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Space Permissions

#### Space Permissions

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

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Validation Middleware

#### Validation Middleware

Located in `apps/api/src/middleware/validations/`. Every route declares its authorization in its route config ([API_ROUTES.md](API_ROUTES.md#authorization)) and the route template adds the middleware. With `permission` or `submodelPermission`, below, the action's rule decides who may take it; `authenticated: true` asks only for a user or a token.

##### validatePermission

Checks an action on the route's loaded record:

```typescript
readRoute({ model: Modules.organizationUser, permission: 'read', responseSchema });
updateRoute({ model: Modules.organizationUser, permission: 'manage', bodySchema, responseSchema });
```

1. Gets the loaded `resource` and `resourceType` from context.
2. Hydrates the resource with the relations the check walks.
3. Checks `check(permix, resourceType, hydrated, action)`.
4. Throws 403 when it fails.

`resourceContextMiddleware` throws 404 (not found) or 409 (multiple matches) before `validatePermission` runs. Resource existence is not secret (ids appear in share links, emails, audit logs); privacy is enforced on field visibility and queries. A resource that must hide its existence needs a middleware that returns 404 when the check fails.

##### validateSubmodelPermission

A non-create route on a submodel (a collection under an owner: `/organization/:id/contacts`, `/organizationUser/:id/integrations`, `/me/integrations`) checks its action in middleware on a pseudo record of the submodel, placed under the loaded owner, so the rule lives with the child model and entitlements on the child apply:

```typescript
// apps/api/src/middleware/validations/validateSubmodelPermission.ts
const { submodel, pseudoRecord } = pseudoRecordOfSubmodel(c);
await validatePseudoRecordsPermission(c, submodel, [{ id: '', ...pseudoRecord }], action);
```

- `pseudoRecordOfSubmodel` (`apps/api/src/lib/permissions/pseudoRecordOfSubmodel.ts`) calls `pseudoRecordsBelowAnchor` (the library's, re-exported from `@template/permissions/rebac`) and sets unused owner-axis columns to `null`: the owner keys, the owner attached, the kind narrowed to the owner's model; `id: ''` never matches a grant keyed by a real row. `validateSubmodelPermission`, `validateDeferredCreatePermission`, and `createInquiry` delegate to `validatePseudoRecordsPermission` (`apps/api/src/lib/permissions/validatePseudoRecordsPermission.ts`), which clones each pseudo record, calls `injectAncestorOwnerKeys` across every axis on the model (reusing the loaded owner from `c` and falling back to cached reads for any other axis), and checks permissions via `validateRecordsPermission`.
- For deferred create routes — top-level `permission: 'create'` (e.g. `POST /organization`) and `submodelPermission: 'create'` (creates, `actionRoute`s with a body, and query-based routes such as `GET …/emailTemplate/lens`) — `routeAuthorizationMiddleware` installs `validateAuthenticatedMiddleware` (rejecting anonymous callers with `401` before parsing), and `makeController` runs `validateDeferredCreatePermission` once right after Zod validation and `requestRefinements`. Each validated item has `permissionRules`/`tenantPermissionRules` omitted, the submodel's pseudo record from `pseudoRecordOfSubmodel` written over it, and `id: ''` pinned last, then passes to `validatePseudoRecordsPermission` (injecting ancestor owner keys across every axis, batch-hydrating, and checking `'create'`, rejecting the entire `many: true` create-many request if any item fails). Deferred create checks see the Zod-validated input (including Zod defaults like `EmailTemplate.locale = 'en'`, `EmailComponent.locale = 'en'`, and `Token.role = null`); omitted fields without a Zod default (including database defaults like `Segment.type` and derived or hook-computed fields like `EmailTemplate.kind` and `Artifact.effectiveReadAccess`) stay `undefined` and fail closed on a positive match to a value. Controller files are checked statically by `scripts/ci/rules/controllers-use-make-controller.sh` and paired at boot for auto-registered modules by `autoRegisterRoutes` via `CONTROLLER_ROUTE`.
- Checks beyond `create` (a token's recent 2FA, `validateDelegateRole`, `validateFullGrant`, an integration's role, an inquiry's `send`) stay in their services.
- The relation comes from `relationToOwner` (`packages/db/src/utils/relationToOwner.ts`): the child's only relation to that owner (`ArtifactPermission.granteeUser`), or of several the one on the `ownerModel` axis. Any other pair throws on each request to that route.
- `submodelPermission` with no `submodel` does not compile, and throws when the route is built.

Routes that still check an action on the owner (a declared `permission` on spaces, members, inquiries, customer relationships, segments) are not migrated yet.

##### Lists under an owner

A model with a five-way owner (`User`, `OrganizationUser`, `Organization`, `Space`, `SpaceUser`; a token also has `Integration`) gets one list per owner kind: `/me/tokens`, `/organizationUser/:id/tokens`, `/organization/:id/tokens`, `/space/:id/tokens`, `/spaceUser/:id/tokens`, `/integration/:id/tokens`. Each tenant and member list returns exactly that owner's rows: an organization's list holds no member's rows. `/me/tokens` is the user's view across tenants: their own tokens and every membership's, each with its `organization`, `organizationUser`, `space` and `spaceUser`.

The controller filters with `submodelOwnerWhere(c)` (`apps/api/src/lib/prisma/submodelOwnerWhere.ts`): the owner keys and kind of the same placement the route's `validateSubmodelPermission('read')` checked. One check on the owner covers every row the list returns, and the two can't drift apart. Visibility-aware and cross-tenant list routes (`Project`, `Artifact`, `ArtifactPlacement`, and `integrationReadManyProjectIntegrations`) instead reflect the actor's permissions directly into Prisma `where` clauses via `fetchAdmittedRecordsWhere` / `fetchSubmodelAdmittedRecordsWhere` (`apps/api/src/lib/prisma/admittedRecordsWhere.ts`), backed by `@inixiative/permissions`' `makeRebacAdmittedRecords` (`packages/permissions/src/rebac/admittedRecords.ts`) and `@inixiative/json-rules`' `toPrisma` + `executePrismaPlan`. Reverse reflection (`admittedActors` in `packages/permissions/src/rebac/admittedActors.ts`) wraps `makeRebacAdmittedActors` beside it for future actor/recipient queries.

```typescript
const { data, pagination } = await paginate(c, db.token, {
  where: submodelOwnerWhere(c),
  omit: { keyHash: true },
});
```

A member's non-visibility list (integrations, tokens) is read by the member and by the organization's owner, never by an admin or another member (`memberOwnedLists.test.ts`); member `Project` lists return `200` filtered to the caller's visibility (`private` hidden from admins, coworkers, and outsiders). In the UI, an organization or space page shows two lists: yours there (the membership's) and the tenant's (`tokenContextQueries` / `integrationContextQueries` with `{ ownedByMyMembership: true }`).

##### The user as a resource

`/me/*` routes check their action like any other route; `meResourceMiddleware` loads `actingUser(c)` as the resource, typed `user`. `actingUser(c)` is the request's user (a user JWT or a spoof), or the user of a User-owned token; anything else has no me and gets 401.

```typescript
submodelPermission: 'read'     // meReadManyContacts, -EmailComponents, -EmailTemplates, -Integrations, -WebhookSubscriptions, -Tokens
submodelPermission: 'create'   // meCreateArtifact, -Contact, -EmailComponent, -EmailTemplate (+ lens/preview), -Flow, -Integration, -IntegrationFamily, -Project, -Segment (+ estimateReach), -Token, -WebhookSubscription
permission: 'read'             // the other meReadMany*
permission: 'operate'          // meCreateInquiry
```

Person-only situations: `apps/api/src/middleware/validations/userOnlyActions.test.ts`, `apps/api/src/lib/context/userActsDirectly.test.ts`.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Frontend Checks

#### Frontend Checks

The frontend runs the same ReBAC engine. `permissions.installPermissionsForUser(me)` (`packages/ui/src/store/slices/permissions.ts`) loads the user's own, organization and space permissions from `/me` through `permissionsOfUser`, mirroring the backend setup. A superadmin gets `permix.setSuperadmin(true)` and every check passes.

| Layer | Entry point |
|-------|-------------|
| Route | the route's declared `permission`, naming the action ([Validation Middleware](#validation-middleware)) |
| Page | `_authenticated.tsx`, `useSyncTenantContextWithUrlAndAuthorizeRoute`, then `findFirstTenantContextThatCanOpenPath`: the nav item's `access` decides "can view"; on failure it falls back to the org (from a space), then user, then public context, else renders `Unauthorized` |
| Nav item | `access(permissions, context, page?)` on `NavItem`; the Sidebar hides items that fail it |
| Component | `canActOnRecordIfPresent(permissions, model, record, action)` / `permissions.check(model, record, action)` |

**Check:**

```typescript
import { canActOnRecordIfPresent } from '@template/ui/lib/canActOnRecordIfPresent';

const permissions = useAppStore((state) => state.permissions);
const canDelete = canActOnRecordIfPresent(permissions, 'organization', org, 'own');  // false when record is missing
```

**Visibility.** `Button` takes `show?: boolean | (() => boolean)` and `disabledText` (setting it disables the button and replaces its text):

```typescript
<Button show={canActOnRecordIfPresent(permissions, 'organization', org, 'own')}>Delete</Button>
```

**Nav access** (`apps/*/app/config/nav/features/*.ts`):

```typescript
export const settingsItem: NavItem = {
  label: 'Settings',
  path: '/settings',
  access: (permissions, context) => permissions.check(...permissionCheckTargetForTenantContext(context), 'read'),
  items: [
    {
      label: 'Auth Providers',
      path: '/authProviders',
      access: (permissions, context) =>
        !!context.organization && permissions.check(...permissionCheckTargetForTenantContext(context), 'own'),
    },
  ],
};
```

`permissionCheckTargetForTenantContext(context)` returns `[model, record]` for the current tenant context (organization, space, or the user).

**useCanActOnInquiry(inquiry, action, side)** fills the current context into the inquiry's source or target side, then checks `inquiryResourcePermission`.

---

### 4b. Code entries

- **isSuperadmin** `packages/permissions/src/roles/shared.ts#isSuperadmin` export const isSuperadmin = (user?: Pick<User, 'platformRole'> | null) =>
- **roleHierarchy** `packages/permissions/src/roles/shared.ts#roleHierarchy` export const roleHierarchy = ['viewer', 'member', 'admin', 'owner'] as const;
- **roleActionMap** `packages/permissions/src/roles/shared.ts#roleActionMap` const roleActionMap: Record<Role, Action> = {
- **roleToStandardAction** `packages/permissions/src/roles/shared.ts#roleToStandardAction` export const roleToStandardAction = (role: Role): Action => roleActionMap[role];
- **organizationRoles** `packages/permissions/src/roles/organization.ts#organizationRoles` export const organizationRoles = {
- **permissionEntryForOrganizationRole** `packages/permissions/src/roles/organization.ts#permissionEntryForOrganizationRole` export const permissionEntryForOrganizationRole = (
- **StandardAction** `packages/permissions/src/client.ts#StandardAction` Base actions - most resources use these
- **OrganizationAction** `packages/permissions/src/client.ts#OrganizationAction` Resource-specific actions (extend StandardAction, can add more)
- **SpaceAction** `packages/permissions/src/client.ts#SpaceAction` export const SpaceAction = { ...StandardAction } as const;
- **UserAction** `packages/permissions/src/client.ts#UserAction` export const UserAction = {
- **TokenAction** `packages/permissions/src/client.ts#TokenAction` export const TokenAction = { create: 'create', delete: 'delete', manage: 'manage' } as const;
- **InquiryAction** `packages/permissions/src/client.ts#InquiryAction` export const InquiryAction = {
- **MemberAction** `packages/permissions/src/client.ts#MemberAction` export type MemberAction = 'changeEntitlements' | 'delete';
- **Action** `packages/permissions/src/client.ts#Action` export type Action =
- **Actor** `packages/permissions/src/client.ts#Actor` export type Actor = { model: ActorModel; record: Record<string, unknown> };
- **ActionState** `packages/permissions/src/client.ts#ActionState` export type ActionState = EngineActionState<Action>;
- **PermissionEntry** `packages/permissions/src/client.ts#PermissionEntry` export type PermissionEntry = EnginePermissionEntry<Action>;
- **EntitlementEntry** `packages/permissions/src/client.ts#EntitlementEntry` export type EntitlementEntry = EngineEntitlementEntry<Action>;
- **Permissions** `packages/permissions/src/client.ts#Permissions` export type Permissions = EnginePermissions<Action>;
- **Permix** `packages/permissions/src/client.ts#Permix` The engine reads any permix back through PermixLike (string actions); ours narrows them to Action.
- **createPermissions** `packages/permissions/src/client.ts#createPermissions` export const createPermissions = (): Permix => {
- **validateFullGrant** `apps/api/src/lib/permissions/validateFullGrant.ts#validateFullGrant` export const validateFullGrant = (

### 4b. Code entries

- **EntitlementChanges** `apps/api/src/lib/permissions/changeEntitlements.ts#EntitlementChanges` export type EntitlementChanges = { add?: EntitlementInput[]; remove?: string[] };
- **changeEntitlements** `apps/api/src/lib/permissions/changeEntitlements.ts#changeEntitlements` The one writer of a target's entitlements. Every added entry passes the grant check, and entries a held row covers (with no lens, or the same lens) are skipped. A held row equal to an added entry but for its lens is replaced: one grant holds one lens. A removal needs only what the caller's route already checked, that the writer administers the holder: taking away never hands on authority. A target left with no rows holds nothing. Rows never change; a removal is a soft delete, so each row's audit entry is its own.
