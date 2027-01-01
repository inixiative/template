<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Member rows, self-grants and writing delegates: Warden knowledge (template)

**Routing:** Is this about member rows (OrganizationUser, SpaceUser), member self-grants, role transitions, or writing delegates (Integrations & Tokens): memberSelfGrant / isMemberSelfGrant (packages/permissions/src/roles/memberSelfGrant.ts), memberRoleTransitions (packages/permissions/src/transitions/memberRoleTransitions.ts), memberRowActions / memberRoleWrite / memberRemoval, validateMemberGrant, validateIntegrationRole, validateTokenWrite, canGrantEntitlement (packages/permissions/src/rebac/canGrantEntitlement.ts), entitlementInputSchema, or creating/minting tokens and integrations by owner kind? Jobs: changing an org or space member role, removing a member, granting entitlements to a member/integration/token, or checking member self-grants.

## Glossary

**memberSelfGrant / isMemberSelfGrant**
Helper (`packages/permissions/src/roles/memberSelfGrant.ts`) building and detecting the immutable `Entitlement` row every `OrganizationUser` / `SpaceUser` holds on itself, backed by the member's `User`, granting the member access to their own member row and member-owned records.

**memberRoleTransitions**
`@inixiative/transitions` action definition (`packages/permissions/src/transitions/memberRoleTransitions.ts`) gating `changeRole` on `OrganizationUser` / `SpaceUser` via `memberRoleWrite(tenant)` on both `from` and `to` states.

**memberRowActions / memberRoleWrite / memberRemoval**
ReBAC rules (`packages/permissions/src/rebac/rebacSchemaRules.ts`) governing `db:OrganizationUser` / `db:SpaceUser` actions, role changes (cannot promote/demote above own role), and member removal (self-leave vs admin/owner removal).

**canGrantEntitlement**
Grantability checker (`packages/permissions/src/rebac/canGrantEntitlement.ts`) verifying the writer holds every action in a candidate `EntitlementInput` on the stand-in records of its anchor and path (with access fields stripped by `withoutAccessFields`).

**validateIntegrationRole / validateMemberGrant / validateTokenWrite**
Service/route validators ensuring a caller can set/change an integration's role, modify a member's entitlements, or mint/modify a token within their own authority.

**entitlementInputSchema**
Zod schema (`packages/permissions/src/rebac/entitlementInputSchema.ts`) validating `EntitlementInput` payloads (`resource`, `actions`, `where?`, `sourceModel`, `sourceId`, `sourcePath?`, `lens?`).

## 1. What this Warden covers

How `OrganizationUser` and `SpaceUser` member rows work in the permission model: the immutable `memberSelfGrant` `Entitlement` row, role assignment via `memberRoleTransitions`, member removal, creating integrations and minting tokens across all 5 owner kinds, and granting entitlements (`canGrantEntitlement`).

### When NOT to speak
- Full `Entitlement` table architecture, `changeEntitlements` writer, or `Permix` installation -> `permissions-roles`.
- `schemaMap` / `tenantPermissionRules` / Record Access -> `permissions-rebac`.
- `@inixiative/transitions` library mechanics -> `lib-transitions`.
- Integration provider validation / `Integration.configuration` / `ProjectIntegration` -> `adapters-integrations` / `settings-attributes`.

## 2. The domain

Every `OrganizationUser` and `SpaceUser` carries a mandatory, non-removable `memberSelfGrant` row in `Entitlement` (created by the `memberSelfGrant` DB hook). Changing a member's `role` is an explicit `@inixiative/transitions` `changeRole` transition checking `memberRoleWrite` on both the old and new role. Delegates (`Integration` and `Token`) can be owned by any of the 5 owner kinds (or an `Integration` for tokens) and never exceed their owner's live permissions.

| Member | Use when | Not when |
|---|---|---|
| **`memberRoleTransitions` (`changeRole`)** | Updating `OrganizationUser.role` or `SpaceUser.role` | Granting extra scoped actions beyond role tier (use `changeEntitlements`) |
| **`memberSelfGrant`** | Automatic hook provisioning a member's self-entitlement on create/revive | Removing or editing via API (refused) |
| **`canGrantEntitlement`** | Validating every added `EntitlementInput` inside `changeEntitlements` | Removing an entitlement (removals never re-check anchor grantability) |

## 3. Everything that exists here, by class

### Class `permissions-members`
- **memberSelfGrant / isMemberSelfGrant** `packages/permissions/src/roles/memberSelfGrant.ts` [primitive] Build and identify a member row's self-grant entitlement | Say: "member self-grant entitlement" | Use: `isMemberSelfGrant(row, member)` | Reach: `import { isMemberSelfGrant, memberSelfGrant } from '@template/permissions'`
- **memberRoleTransitions** `packages/permissions/src/transitions/memberRoleTransitions.ts` [schema] `@inixiative/transitions` `changeRole` definition for `organization` and `space` member rows | Say: "transition a member's role" | Use: `memberRoleTransitions('organization')` | Reach: `import { memberRoleTransitions } from '@template/permissions/transitions'`
- **canGrantEntitlement** `packages/permissions/src/rebac/canGrantEntitlement.ts` [helper] Check whether a caller may grant an `EntitlementEntry` | Say: "check if caller can grant an entitlement" | Use: `canGrantEntitlement(...)` | Reach: `packages/permissions/src/rebac/canGrantEntitlement.ts`
- **entitlementInputSchema** `packages/permissions/src/rebac/entitlementInputSchema.ts` [schema] Zod schema for `EntitlementInput` write payloads | Say: "validate entitlement input body" | Use: `entitlementInputSchema.array()` | Reach: `packages/permissions/src/rebac/entitlementInputSchema.ts`
- **validateIntegrationRole** `apps/api/src/modules/integration/validations/validateIntegrationRole.ts` [helper] Validate caller can assign an integration's role / `full` flag | Say: "validate integration role assignment" | Use: `validateIntegrationRole(...)` | Reach: `apps/api/src/modules/integration/validations/validateIntegrationRole.ts`

## 4. The specifics, in full

## Member Rows

`memberRowActions(tenant)` in `packages/permissions/src/rebac/rebacSchemaRules.ts` gives `db:OrganizationUser` (tenant `organization`) and `db:SpaceUser` (tenant `space`) their actions. The two sides of a member row are separate actions:

| Action on M1 | Who holds it | Rule |
|---|---|---|
| `operate` (being M1) | U1, and whoever holds M1's own permissions whole | `{ rel: 'user', action: 'manage' }`, plus the member self-grant |
| `manage` (administering M1) | an admin or owner of O1 | `own`, or `manage` on O1 |
| `own` | the owner of O1 | `own` on O1 |
| `read` | U1, O1's admins and owner, and anyone who reads O1 | `operate`, `manage`, `read` on U1, or `read` on O1 |
| `leave` | U1 | `{ rel: 'user', action: 'manage' }` |
| `delegateFull` | U1, as a person | `actorIsUser` and `operate` |

So the owner of O1 owns M1 and still does not operate it: removing M1 is the owner's, acting as M1 is U1's (`packages/permissions/src/rebac/memberRow.test.ts`). A member's things (its integrations, its tokens) are administered by `operate` on the member row, so they follow the person, not the tenant.

### The Member Self-Grant

`operate` on M1 comes from U1 by the schema walk. A delegate holding M1's permissions has no U1 in its table, so M1 carries its own `operate` as a stored entitlement, the member self-grant (`packages/permissions/src/roles/memberSelfGrant.ts`):

```typescript
memberSelfGrant('db:OrganizationUser', { id: M1.id })
// {
//   resource: 'db:OrganizationUser',
//   anchor: { resource: 'db:OrganizationUser', id: M1.id },
//   actions: { operate: true },
// }
```

- **Anchored at the member row itself, with no `where`** (Aron, 2026-11-14). A self anchor reaches M1 and nothing else, so it never reaches U1's other member rows (U1's member row in another organization, or SM1). Why this shape: an unconditional entitlement with no lens counts in the grant check's first pass like a role on its record ([Granting below a held row](#granting-below-a-held-row)), so a `full` delegate of M1 can grant over M1's own integrations. The old shape (anchored at U1 along `user`, `where id = M1`) had a `where`, so it never counted there and a member-owned grant over the member's own integration was refused.
- **Backed by the member's user.** A member's stored entitlements are installed with an owner that must still allow each action on each record. Every other entitlement on M1 is backed by O1's owner grant; the self-grant is backed by U1 (`permissionEntryForOwnUser(U1)`), because O1's owner does not hold `operate` on M1 and would back nothing. At read time U1 still operates M1 through the normal walk, so the self-grant holds exactly as long as M1 is U1's.
- **Only that exact entry is backed by the user.** `permissionsOfUser` splits a member's entitlements with `isMemberSelfGrant(resource, member)`: an entry equal to the self-grant of that very row (resource, anchor, no `where`, `operate` alone; a lens is not part of the entry) goes to U1; everything else, including a wider entry anchored on U1 or M1's self-grant copied onto M2, goes to the tenant. Backing a wider entry by the user would let whoever writes member entitlements spend the user's authority (`apps/api/src/lib/permissions/memberSelfGrant.test.ts`).
- **The `memberSelfGrant` hook writes it; a guard keeps it.** The hook (`apps/api/src/hooks/memberSelfGrant/hook.ts`, after `create`, `createManyAndReturn` and an `upsert` that creates, on `OrganizationUser` and `SpaceUser`) writes the self-grant as an `Entitlement` row targeted at the new member, once the member has its id. A member created tombstoned (a transferred space's dropped people, `transferSpace`) gets its self-grant tombstoned with the member's own `deletedAt`, so reviving the member revives the grant. The guard `memberSelfGrant:kept` (same file, after updates on `Entitlement`) refuses with 422 any write that tombstones a not-deleted member's self-grant, by id or in bulk; only the cascade from the member's own tombstone takes it. Rows are immutable, so the grant can't be weakened in place either (`apps/api/src/hooks/memberSelfGrant/hook.test.ts`).

Who holds `operate` on M1, then: U1 through the walk; a `full` delegate of M1 (or of U1), through the self-grant installed with M1's permissions; and a role delegate only when it is given `operate` on M1 by hand.

### Role Assignment

Writing a member's role is `memberRoleWrite(tenant)`: `manage` at the tenant, and hold there the role being set (`owner` needs `own`, `admin` `manage`, `member` `operate`, `viewer` `read`). It is the `changeRole` transition (`packages/permissions/src/transitions/memberRoleTransitions.ts`), checked on the row as it is and as it will be ([Transitions](#transitions)):

```typescript
await assertTransition(permix, 'organizationUser', 'changeRole', orgUser, { role: body.role ?? orgUser.role });
```

| Assigner role | Can assign |
|---|---|
| owner | owner, admin, member, viewer |
| admin | admin, member, viewer |
| member | nothing |
| viewer | nothing |

The last-owner check stays in code: `validateNotLastOwner(organizationId)` (`apps/api/src/modules/organization/validations/validateNotLastOwner.ts`) answers 400 "Cannot remove last owner" when an organization's only owner is removed (`organizationUserDelete`) or demoted (`organizationUserUpdate`); both controllers call it only when the row being changed is an owner. `memberRoleWrite` also gates writing a member's entitlements (`validateMemberGrant`, `apps/api/src/lib/permissions/validateMemberGrant.ts`).

Removing a member checks `memberRemoval(tenant)` at the route: `leave` (U1 leaves) or `memberRoleWrite` on the row. Removing tombstones the member row: `softDeleteCascade` tombstones what it owned (its integrations, its tokens, its entitlement rows), and a later invite revives the row with what died with it, except its tokens: a token never revives (`SKIP_REVIVE`), and neither do its entitlement rows (`memberRemoval.test.ts`, `entitlementRows.test.ts`). A tombstoned member is not found by the routes, so its user mints nothing on it.

---

## Integrations and Tokens by Owner Kind

Who administers a delegate depends on its owner's kind. Nobody owns an integration or a token: neither has an `own` action.

### Integrations

`integrationAdministering` and `integrationAccess` (`rebacSchemaRules.ts`) make up `db:Integration`:

| Integration owned by | `read` | `operate` | `manage` | `delete` | `delegateFull` |
|---|---|---|---|---|---|
| a user (U1) | U1 | U1 | U1 (`manage` on U1) | U1 | U1, as a person |
| a tenant (IO, owned by O1) | `read` on O1 | `operate` on O1 | `manage` on O1 | `manage` on O1 | `own` on O1, as a person |
| a member (I1, owned by M1) | `operate` on M1; the owner of O1 (`own` on M1) | `operate` on M1 | `operate` on M1 | `operate` on M1; the owner of O1 | `operate` on M1, as a person |

So for IO a viewer of O1 reads, a member uses it, an admin administers it; for I1 the owner of O1 reads and deletes it (cleanup of something abandoned) and nothing more, and admins hold nothing (`apps/api/src/lib/permissions/integrationsUnderOrganization.test.ts`). A space member's integration works the same with S1 as the tenant; the owner of O1 owns S1's member rows, so they read and delete those too.

Every kind under O1, for the owner and an admin of O1:

| Integration owned by | Owner of O1 | Admin of O1 |
|---|---|---|
| O1 | read, operate, manage, delete | read, operate, manage, delete |
| S1 | read, operate, manage, delete | nothing |
| M1 | read, delete | nothing |
| SM1 | read, delete | nothing |

### Creating an Integration

Each create route checks `create` on a pseudo integration placed under the loaded owner (`validateSubmodelPermission('create')`), then `createIntegration` (`apps/api/src/modules/integration/services/createIntegration.ts`) checks the role with `validateIntegrationRole` and writes the row and its entitlements in one transaction.

| Route | `create` passes when |
|---|---|
| `POST /me/integrations` | `operate` on the user |
| `POST /organization/:id/integrations`, `POST /space/:id/integrations` | `manage` on the tenant |
| `POST /organizationUser/:id/integrations`, `POST /spaceUser/:id/integrations` | `operate` on the member row, and `operate` at the member's tenant (O1 for M1, S1 for SM1) |

So U1 adds I1 on M1 as a member of O1; a viewer of O1 adds none, and a role token on M1 adds none (it does not operate M1). A full token of U1 or of M1 adds one when U1 is at least a member.

### Tokens

`db:Token` has `leave`, `read`, `create` and `delete`; `read` and `delete` are `leave` or `tokenAdministering`, which follows the token's owner kind:

| Token owned by | `read` and `delete` |
|---|---|
| a user | that user (`manage` on the user) |
| a tenant | `manage` on the tenant (an admin of O1 reads and revokes O1's tokens) |
| a member | `operate` on the member row; the owner of the tenant (`own` on the row) |
| an integration | whoever may `delete` that integration |

`leave` is `operate` on the token's `user`: a token on a member row, or on a user's or member's integration, carries that user's id, so U1 always revokes tokens made for U1. Deleting only removes access, so a token may revoke within its reach; minting and updating stay person-only. On I1's tokens the owner of O1 revokes and an admin does not (`integrationsUnderOrganization.test.ts`).

### Minting a Token

Every create-token route calls `createToken` (`apps/api/src/modules/me/services/createToken.ts`), which checks `create` on a pseudo token. The rule is `actorIsUser` and `actorMayCreateTokenAtOwnerWithRole`:

- the owner is an organization or space you may `manage` (admin and above), or a user you manage (a token on M1 carries U1, so only U1 mints on M1). A member below admin mints on their own user, member row and integrations, and a token on a member row or its integration ends with the membership; a tenant's token is durable, and outlasts the admin who minted it;
- for a token on an integration, the same is asked of the integration's owner;
- the role is any role when the chain ends at a user or a member row (it is capped at use), and otherwise a role you hold at the owner (`roleHeldAtOwner`; for an integration's token, at the integration's owner).

Then `validateDelegateRole` refuses a role on a token whose integration has no role and is not `full` (422: the role would narrow nothing), `validateFullGrant` runs when the body sets `full` ([Full and delegateFull](#full-and-delegatefull)). The token row and its entitlements are written in one transaction: the token first, then the body's entries through the one writer, `changeEntitlements` ([Changing Entitlements](#changing-entitlements)), which checks every entry. A token with no role and no entitlements is minted and holds nothing. Creating an integration does the same (`apps/api/src/modules/integration/services/createIntegration.ts`).

`PATCH /token/:id` changes `name`, `role` and `full`; `validateTokenWrite` checks `create` on the token as it is and as it will be, plus `validateFullGrant` when it will be `full`, so changing a tenant's token takes `manage` on the tenant too. A token never changes itself.

An entitlement on a token is its own row, anchored at the resource: one an admin copied onto a tenant's token stays when the admin's own row is revoked. Revoke it on the token.

---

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

### 4b. Code entries

- **fullDelegateRules** `apps/api/src/hooks/rules/fullDelegateRules.ts#fullDelegateRules` export const fullDelegateRules = {
- **registerMemberSelfGrantHook** `apps/api/src/hooks/memberSelfGrant/hook.ts#registerMemberSelfGrantHook` export const registerMemberSelfGrantHook = () => {

### 4b. Code entries

- **validateIntegrationRole** `apps/api/src/modules/integration/validations/validateIntegrationRole.ts#validateIntegrationRole` export const validateIntegrationRole = async (

### 4a. Doc sections

- `docs/claude/PERMISSIONS.md`: Member Rows; Integrations and Tokens by Owner Kind; Writing Delegates

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Member Rows

#### Member Rows

`memberRowActions(tenant)` in `packages/permissions/src/rebac/rebacSchemaRules.ts` gives `db:OrganizationUser` (tenant `organization`) and `db:SpaceUser` (tenant `space`) their actions. The two sides of a member row are separate actions:

| Action on M1 | Who holds it | Rule |
|---|---|---|
| `operate` (being M1) | U1, and whoever holds M1's own permissions whole | `{ rel: 'user', action: 'manage' }`, plus the member self-grant |
| `manage` (administering M1) | an admin or owner of O1 | `own`, or `manage` on O1 |
| `own` | the owner of O1 | `own` on O1 |
| `read` | U1, O1's admins and owner, and anyone who reads O1 | `operate`, `manage`, `read` on U1, or `read` on O1 |
| `leave` | U1 | `{ rel: 'user', action: 'manage' }` |
| `changeEntitlements` (who may change M1's entitlements) | an admin or owner of O1 who holds there the role M1 has | `memberRoleWrite(tenant)` |
| `delete` (removing M1) | U1, and an admin or owner of O1 who holds there the role M1 has | `leave`, or `memberRoleWrite(tenant)` |
| `delegateFull` | U1, as a person | `actorIsUser` and `operate` |

So the owner of O1 owns M1 and still does not operate it: removing M1 is the owner's, acting as M1 is U1's (`packages/permissions/src/rebac/memberRow.test.ts`). A member's things (its integrations, its tokens) are administered by `operate` on the member row, so they follow the person, not the tenant.

##### The Member Self-Grant

`operate` on M1 comes from U1 by the schema walk. A delegate holding M1's permissions has no U1 in its table, so M1 carries its own `operate` as a stored entitlement, the member self-grant (`packages/permissions/src/roles/memberSelfGrant.ts`):

```typescript
memberSelfGrant('db:OrganizationUser', { id: M1.id })
// {
//   resource: 'db:OrganizationUser',
//   anchor: { resource: 'db:OrganizationUser', id: M1.id },
//   actions: { operate: true },
// }
```

- **Anchored at the member row itself, with no `where`** (Aron, 2026-11-14). A self anchor reaches M1 and nothing else, so it never reaches U1's other member rows (U1's member row in another organization, or SM1). Why this shape: an unconditional entitlement with no lens counts in the grant check's first pass like a role on its record ([Granting below a held row](#granting-below-a-held-row)), so a `full` delegate of M1 can grant over M1's own integrations. The old shape (anchored at U1 along `user`, `where id = M1`) had a `where`, so it never counted there and a member-owned grant over the member's own integration was refused.
- **Backed by the member's user.** A member's stored entitlements are installed with an owner that must still allow each action on each record. Every other entitlement on M1 is backed by O1's owner grant; the self-grant is backed by U1 (`permissionEntryForOwnUser(U1)`), because O1's owner does not hold `operate` on M1 and would back nothing. At read time U1 still operates M1 through the normal walk, so the self-grant holds exactly as long as M1 is U1's.
- **Only that exact entry is backed by the user.** `permissionsOfUser` splits a member's entitlements with `isMemberSelfGrant(resource, member)`: an entry equal to the self-grant of that very row (resource, anchor, no `where`, `operate` alone; a lens is not part of the entry) goes to U1; everything else, including a wider entry anchored on U1 or M1's self-grant copied onto M2, goes to the tenant. Backing a wider entry by the user would let whoever writes member entitlements spend the user's authority (`apps/api/src/lib/permissions/memberSelfGrant.test.ts`).
- **The `memberSelfGrant` hook writes it; a guard keeps it.** The hook (`apps/api/src/hooks/memberSelfGrant/hook.ts`, after `create`, `createManyAndReturn` and an `upsert` that creates, on `OrganizationUser` and `SpaceUser`) writes the self-grant as an `Entitlement` row targeted at the new member, once the member has its id. A member created tombstoned (a transferred space's dropped people, `transferSpace`) gets its self-grant tombstoned with the member's own `deletedAt`, so reviving the member revives the grant. The guard `memberSelfGrant:kept` (same file, after updates on `Entitlement`) refuses with 422 any write that tombstones a not-deleted member's self-grant, by id or in bulk; only the cascade from the member's own tombstone takes it. Rows are immutable, so the grant can't be weakened in place either (`apps/api/src/hooks/memberSelfGrant/hook.test.ts`).

Who holds `operate` on M1, then: U1 through the walk; a `full` delegate of M1 (or of U1), through the self-grant installed with M1's permissions; and a role delegate only when it is given `operate` on M1 by hand.

##### Role Assignment

Writing a member's role is `memberRoleWrite(tenant)`: `manage` at the tenant, and hold there the role being set (`owner` needs `own`, `admin` `manage`, `member` `operate`, `viewer` `read`). It is the `changeRole` transition (`packages/permissions/src/transitions/memberRoleTransitions.ts`), checked on the row as it is and as it will be ([Transitions](#transitions)):

```typescript
await assertTransition(permix, 'organizationUser', 'changeRole', orgUser, { role: body.role ?? orgUser.role });
```

| Assigner role | Can assign |
|---|---|
| owner | owner, admin, member, viewer |
| admin | admin, member, viewer |
| member | nothing |
| viewer | nothing |

The last-owner check stays in code: `validateNotLastOwner(organizationId)` (`apps/api/src/modules/organization/validations/validateNotLastOwner.ts`) answers 400 "Cannot remove last owner" when an organization's only owner is removed (`organizationUserDelete`) or demoted (`organizationUserUpdate`); both controllers call it only when the row being changed is an owner. The same rule, named `changeEntitlements` on the member row, gates writing a member's entitlements.

Removing a member checks `delete` at the route: `leave` (U1 leaves) or `memberRoleWrite` on the row. Removing tombstones the member row: `softDeleteCascade` tombstones what it owned (its integrations, its tokens, its entitlement rows), and a later invite revives the row with what died with it, except its tokens: a token never revives (`SKIP_REVIVE`), and neither do its entitlement rows (`memberRemoval.test.ts`, `entitlementRows.test.ts`). A tombstoned member is not found by the routes, so its user mints nothing on it.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Integrations and Tokens by Owner Kind

#### Integrations and Tokens by Owner Kind

Who administers a delegate depends on its owner's kind. Nobody owns an integration or a token: neither has an `own` action.

##### Integrations

`integrationAdministering` and `integrationAccess` (`rebacSchemaRules.ts`) make up `db:Integration`:

| Integration owned by | `read` | `operate` | `manage` | `delete` | `delegateFull` |
|---|---|---|---|---|---|
| a user (U1) | U1 | U1 | U1 (`manage` on U1) | U1 | U1, as a person |
| a tenant (IO, owned by O1) | `read` on O1 | `operate` on O1 | `manage` on O1 | `manage` on O1 | `own` on O1, as a person |
| a member (I1, owned by M1) | `operate` on M1; the owner of O1 (`own` on M1) | `operate` on M1 | `operate` on M1 | `operate` on M1; the owner of O1 | `operate` on M1, as a person |

So for IO a viewer of O1 reads, a member uses it, an admin administers it; for I1 the owner of O1 reads and deletes it (cleanup of something abandoned) and nothing more, and admins hold nothing (`apps/api/src/lib/permissions/integrationsUnderOrganization.test.ts`). A space member's integration works the same with S1 as the tenant; the owner of O1 owns S1's member rows, so they read and delete those too.

Every kind under O1, for the owner and an admin of O1:

| Integration owned by | Owner of O1 | Admin of O1 |
|---|---|---|
| O1 | read, operate, manage, delete | read, operate, manage, delete |
| S1 | read, operate, manage, delete | nothing |
| M1 | read, delete | nothing |
| SM1 | read, delete | nothing |

**Integration families** (`db:IntegrationFamily`, FEAT-034) take the same owner rules, `integrationAdministering` without `delegateFull` (a family is not a delegate: no role, no `full`, no tokens) plus `integrationAccess`, so each row of the tables above holds for a family of that owner. A member reaches its family upward through the family's own owner, never the other way: holding an integration grants nothing on its family, and `manage` on a family is its owner's. A family is set up on its owner's `integrationFamilies` create route, which declares `submodelPermission: 'create'` (checked on the pseudo family under the owner in `makeController`), so it takes `integrationAdministering.create` as an integration does.

##### Creating an Integration

Each create route checks `create` on a pseudo integration placed under the loaded owner (`submodelPermission: 'create'`), then `createIntegration` (`apps/api/src/modules/integration/services/createIntegration.ts`) checks the role with `validateIntegrationRole` and writes the row and its entitlements in one transaction.

| Route | `create` passes when |
|---|---|
| `POST /me/integrations` | `operate` on the user |
| `POST /organization/:id/integrations`, `POST /space/:id/integrations` | `manage` on the tenant |
| `POST /organizationUser/:id/integrations`, `POST /spaceUser/:id/integrations` | `operate` on the member row, and `operate` at the member's tenant (O1 for M1, S1 for SM1) |

So U1 adds I1 on M1 as a member of O1; a viewer of O1 adds none, and a role token on M1 adds none (it does not operate M1). A full token of U1 or of M1 adds one when U1 is at least a member.

##### Tokens

`db:Token` has `leave`, `manage`, `read`, `create` and `delete`. `manage` is `tokenAdministering`, which follows the token's owner kind; `read` and `delete` are `leave` or `manage`:

| Token owned by | `manage` (and so `read` and `delete`) |
|---|---|
| a user | that user (`manage` on the user) |
| a tenant | `manage` on the tenant (an admin of O1 reads and revokes O1's tokens) |
| a member | `operate` on the member row; the owner of the tenant (`own` on the row) |
| an integration | whoever may `delete` that integration |

`leave` is `operate` on the token's `user`: a token on a member row, or on a user's or member's integration, carries that user's id, so U1 always revokes tokens made for U1. Deleting only removes access, so a token may revoke within its reach; minting and updating stay person-only. On I1's tokens the owner of O1 revokes and an admin does not (`integrationsUnderOrganization.test.ts`).

##### Minting a Token

Every create-token route declares `submodelPermission: 'create'` (checked post-validation by `makeController` on the token's pseudo record under the loaded owner) and calls `createToken` (`apps/api/src/modules/me/services/createToken.ts`). The rule is `actorIsUser` and `actorMayCreateTokenAtOwnerWithRole`:

- the owner is an organization or space you may `manage` (admin and above), or a user you manage (a token on M1 carries U1, so only U1 mints on M1). A member below admin mints on their own user, member row and integrations, and a token on a member row or its integration ends with the membership; a tenant's token is durable, and outlasts the admin who minted it;
- for a token on an integration, the same is asked of the integration's owner;
- the role is any role when the chain ends at a user or a member row (it is capped at use), and otherwise a role you hold at the owner (`roleHeldAtOwner`; for an integration's token, at the integration's owner).

Then `validateDelegateRole` refuses a role on a token whose integration has no role and is not `full` (422: the role would narrow nothing), `validateFullGrant` runs when the body sets `full` ([Full and delegateFull](#full-and-delegatefull)). The token row and its entitlements are written in one transaction: the token first, then the body's entries through the one writer, `changeEntitlements` ([Changing Entitlements](#changing-entitlements)), which checks every entry. A token with no role and no entitlements is minted and holds nothing. Creating an integration does the same (`apps/api/src/modules/integration/services/createIntegration.ts`).

`PATCH /token/:id` changes `name`, `role` and `full`. The route requires `manage` on the token, so the first check never depends on what the body holds. `validateTokenWrite` then checks `create` on the token as it is and as it will be, plus `validateFullGrant` when it will be `full`, so changing a tenant's token takes `manage` on the tenant too. A token never changes itself.

An entitlement on a token is its own row, anchored at the resource: one an admin copied onto a tenant's token stays when the admin's own row is revoked. Revoke it on the token.

---

<!-- unit doc:docs/claude/PERMISSIONS.md -->
**Source:** `docs/claude/PERMISSIONS.md` § Writing Delegates

#### Writing Delegates

##### Integrations Are Delegates

An integration has a nullable `role`, `full` and `entitlements`, held over its owner (a user, a member or a tenant), and can own tokens. An integration's token (`ownerModel: Integration`) carries `integrationId` as its owner key plus its integration's own owner keys, injected at create by the `falsePolymorphism:ancestorOwnerKeys` hook; the keys are tenancy, for scans, revocation and rate-limit buckets. It is listed only under its integration (`/integration/:id/tokens`), never in its tenant's list. An integration acts only through its tokens (`integrationDelegate.test.ts`, `packages/permissions/src/rebac/delegation.test.ts`).

##### An Integration's Role

`validateIntegrationRole` (`apps/api/src/modules/integration/validations/validateIntegrationRole.ts`) checks the body on a hydrated pseudo integration: `validateFullGrant` when it is `full`, else `integrationRoleWrite`: `delegateFull` on the integration's owner, or `manage` on the integration with the role being set held at its owner (`roleHeldAtOwner`: `owner` needs `own` there, `admin` `manage`, `member` `operate`, `viewer` or none `read`). On I1 the owner is M1, so U1 as a person holds `delegateFull` on M1 and can set any role; a token operating M1 falls through to `roleHeldAtOwner` (`member` through `operate` on M1, `admin` or `owner` only when it also holds `manage` or `own` on M1).

Create runs it once; `PATCH /integration/:id` with `role` or `full` runs it on the row as it is and as it will be. Setting `role` to null is allowed; an integration left with no role and no entitlements holds nothing.

##### Granting an Entitlement

A grant is an action: the writer must be able to take every action the delegate would hold, on every record the entitlement reaches. `validateEntitlementGrants` (`apps/api/src/lib/permissions/validateEntitlementGrants.ts`) fetches and hydrates the anchor, `pseudoRecordsOfEntitlement` (the library's, over `schemaMap`) builds one pseudo record per kind the entry reaches, and `canGrantEntitlement` judges every one in two passes:

1. **The writer's role table, and what it holds outright above the record.** The writer's table (no actor) takes each action on the pseudo record, and a field the record does not carry fails every rule on it. The pseudo record never carries its own key, so a rule that rests on an empty column (a null check beside `id exists`) is not grantable over many records. A rule on `actor:` rows never passes, so a person-only action is never grantable. An entitlement the writer holds counts here too, like a role on its record, when it is marked `grantsBelow` and sits on a real row above the pseudo record ([Granting below a held row](#granting-below-a-held-row)).
2. **One held entitlement.** Failing that, the entry is one entitlement the writer holds, passed on whole: same resource and anchor, each action held or reached by pure delegation (holding `manage` grants `read`), its `where` copied or narrowed (an `all` holding every conjunct of the held `where` plus more: held `C`, granted `all: [A, B, C]`), and its granter still backing each action. The lens is never copied: lenses compose down the chain ([the lens](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)). Held entitlements never combine: to pass on two, grant two.

###### Granting below a held row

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

### 4b. Code entries

- **memberRoleWrite** `packages/permissions/src/rebac/rebacSchemaRules.ts#memberRoleWrite` export const memberRoleWrite = (tenant: 'organization' | 'space'): ActionRule => ({
- **memberRowActions** `packages/permissions/src/rebac/rebacSchemaRules.ts#memberRowActions` export const memberRowActions = (tenant: 'organization' | 'space') => ({
- **integrationAdministering** `packages/permissions/src/rebac/rebacSchemaRules.ts#integrationAdministering` export const integrationAdministering = {
- **integrationAccess** `packages/permissions/src/rebac/rebacSchemaRules.ts#integrationAccess` export const integrationAccess = {
- **integrationRoleWrite** `packages/permissions/src/rebac/rebacSchemaRules.ts#integrationRoleWrite` Read on an integration row, whose owner is never another integration.
- **actorMayCreateTokenAtOwnerWithRole** `packages/permissions/src/rebac/rebacSchemaRules.ts#actorMayCreateTokenAtOwnerWithRole` export const actorMayCreateTokenAtOwnerWithRole: ActionRule = {
- **tokenAdministering** `packages/permissions/src/rebac/rebacSchemaRules.ts#tokenAdministering` export const tokenAdministering: ActionRule = {
- **MemberResource** `packages/permissions/src/roles/memberSelfGrant.ts#MemberResource` export type MemberResource = 'db:OrganizationUser' | 'db:SpaceUser';
- **memberSelfGrant** `packages/permissions/src/roles/memberSelfGrant.ts#memberSelfGrant` export const memberSelfGrant = (
- **isMemberSelfGrant** `packages/permissions/src/roles/memberSelfGrant.ts#isMemberSelfGrant` export const isMemberSelfGrant =
- **memberRoleTransitions** `packages/permissions/src/transitions/memberRoleTransitions.ts#memberRoleTransitions` export const memberRoleTransitions = (
