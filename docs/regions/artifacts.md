<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Artifacts: Warden knowledge (template)

**Routing:** Is this about Artifacts (FEAT-009): Artifact model, ArtifactKind (root, folder, file), isContainerKind / isRootKind / canContain, ARTIFACT_MAX_DEPTH / ARTIFACT_MAX_CHILDREN, ArtifactPlacement (readAccess: inherit | private | tenant | public; operateAccess: inherit | private | tenant), ArtifactAncestor, ArtifactPermission, ArtifactEffectivePermission, File / FileVersion, ResourceBinding, ownerRootArtifact hook, artifactTree hooks (syncArtifactAncestors, syncPermissionDescendants, reparentOrphanedArtifacts), artifactResourcePermission / artifactPlacementResourcePermission / artifactPermissionResourcePermission, artifactEffectiveRole, createArtifact / createArtifactPlacement / updateArtifactPlacement / moveArtifactPlacement / copyArtifact / deleteArtifactPlacement, readArtifactDetail / includeArtifactDetail, accessibleArtifactWhere, transferArtifact Inquiry, or withArtifactOwnersLock? Jobs: building file/folder/workspace storage, placing or moving items in containers, sharing artifacts with grants or public/tenant access, transferring artifact ownership, or reading an owner workspace tree.

## Glossary

**Artifact**
Single table (`packages/db/prisma/schema/artifact.prisma`) for anything owned, placed in containers, shared, or made public; carries an immutable `kind` (`ArtifactKind`) and materialized `effectiveReadAccess` / `effectiveOperateAccess`.

**ArtifactKind**
Prisma enum (`root`, `folder`, `file`; forks add kinds below the template marker) mirrored in `packages/shared/src/artifact/index.ts`.

**ArtifactKind.root**
Per-owner eager root container provisioned by `ownerRootArtifact` on owner create/upsert/revive; unique per owner via partial unique index; cannot be deleted, renamed, moved, copied, or directly granted via API (422).

**ArtifactPlacement**
Pure container -> member edge (`containerArtifactId`, `artifactId`) carrying placement-level `readAccess` (`inherit | private | tenant | public`) and `operateAccess` (`inherit | private | tenant`). Hard-deleted on tombstone and audit-enabled.

**ArtifactAncestor**
Materialized ancestor closure table (`artifactId`, `ancestorArtifactId`, `depth`, `inherits`) kept in sync by `artifactTree` hooks; `inherits = false` on cross-owner placements prevents leaking access across owners.

**ArtifactPermission**
Explicit per-principal grant (`granteeModel`: User, Organization, Space, OrganizationUser, SpaceUser, CustomerRelationship) stored on `Artifact` (survives folder moves), optionally expiring via `expiresAt` checked against `actor:Clock.now`.

**ArtifactEffectivePermission**
Materialized join table flattening `ArtifactPermission` onto inheriting descendants so ReBAC reaches grants in 1 `down` jump (`/// @permissions(down: [...])`).

**ReadAccess / OperateAccess**
Shared access enums (`packages/db/prisma/schema/access.prisma`): `ReadAccess` (`public | tenant | private`) and `OperateAccess` (`tenant | private`). `Artifact.effectiveReadAccess` and `effectiveOperateAccess` materialize the most permissive same-owner placement access.

**ResourceBinding**
Table binding a consumer resource to an artifact (`preserveOnRevoke`, `fromVersion`, `File.sourceFileId`) so revoking access or transferring ownership with `keepTracking` does not break downstream uses.

**canContain / isContainerKind / isRootKind**
Catalog predicates in `packages/shared/src/artifact/index.ts` governing which kinds can hold children; replaces ad-hoc `kind === 'folder'` checks.

**ownerRootArtifact**
DB hook (`apps/api/src/hooks/ownerRootArtifact/hook.ts`) eagerly provisioning each owner's `ArtifactKind.root` container on create/upsert/revive, cached per owner via `fetchThroughCache`.

**artifactTree**
DB hooks (`apps/api/src/hooks/artifactTree/`) maintaining `ArtifactAncestor`, `ArtifactEffectivePermission`, `Artifact.effectiveReadAccess`, `Artifact.effectiveOperateAccess`, and reparenting orphaned same-owner items to root (`reparentOrphanedArtifacts`).

**transferArtifact**
Inquiry service (`apps/api/src/modules/inquiry/services/transferArtifact/`) for deliberate cross-owner artifact ownership transfer with optional `keepTracking` / `allowTracking`.

**withArtifactOwnersLock**
Deterministic owner lock wrapper (`withOwnerLock(owner, 'containers')`) required before mutating placements, access, permissions, transfers, or deletes.

**artifactEffectiveRole**
Caller-reflected role helper (`packages/permissions/src/rebac/check.ts`) computing the highest `Role` held on an artifact independent of `effectiveReadAccess` / `effectiveOperateAccess`.

## 1. What this Warden covers

Everything about the `Artifact` system (FEAT-009): the `Artifact` / `ArtifactPlacement` / `ArtifactAncestor` / `ArtifactPermission` / `ArtifactEffectivePermission` / `File` / `FileVersion` / `ResourceBinding` schema, containment and caps, placement access and cross-owner resharing, materialized tree/root hooks, ReBAC rules, 1-step detail navigation, safe container deletion, and `transferArtifact` ownership transfers.

### When NOT to speak
- General ReBAC engine, `schemaMap`, `tenantPermissionRules`, or `ProjectAccess` -> `permissions-rebac` (or `lib-permissions` for `@inixiative/permissions` internals).
- Generic Inquiry lifecycle / handler contract or `transferSpace` -> `inquiry-handlers` / `inquiry-routes-ui`.
- Batch execution engine (`POST /api/v1/batch/execute`, `strategy: 'transactionAll'`) -> `batch`.
- Generic Redis read-through caching (`fetchThroughCache` / `fetchManyThroughCache`) or owner locks -> `redis-caching-rate-limits` / `concurrency-locks`.
- Settings & `Project` / `ProjectIntegration` -> `settings-attributes`.

## 2. The domain

Artifacts unify files, folders, workspace roots, and fork-defined kinds under one `Artifact` table with 5-way ownership (`User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`). Containment is modeled as a DAG of `ArtifactPlacement` edges (an item can sit in multiple containers; cycles, depth > `ARTIFACT_MAX_DEPTH` = 50, and children > `ARTIFACT_MAX_CHILDREN` = 500 are refused).

### Sibling comparison: how access and organization differ

| Member | Use when | Not when |
|---|---|---|
| **Placement `readAccess` / `operateAccess`** | Sharing via folder/root visibility (`inherit`, `private`, `tenant`, `public`) or cross-owner pinning | Granting a specific external person/org/customer without opening the folder (use `ArtifactPermission`) |
| **`ArtifactPermission`** | Explicit grant to a user, org, space, member, or `CustomerRelationship`, optionally time-limited (`expiresAt`), surviving folder moves | Opening everything in a workspace to all org/space members (use placement `readAccess: 'tenant'` / `operateAccess: 'tenant'`) |
| **Cross-owner `ArtifactPlacement`** | Pinning/organizing someone else's public or shared artifact in your own folder/root (`inherits = false`, never mutates target's effective access) | Handing ownership to another owner (use `transferArtifact` Inquiry) |
| **`transferArtifact` Inquiry** | Permanently moving ownership of a non-container artifact to another user, org, or space (wipes old placements/grants; optional `keepTracking`) | Copying bytes/metadata into another workspace while keeping the original (use `POST /artifact/:id/copy`) |
| **`DELETE /artifact/:id` + `/v1/batch`** | Deleting a container alone (reparents exclusive children to root) or deleting exclusive contents + container atomically in a `transactionAll` batch | Writing a bespoke recursive delete-many endpoint |
| *Nothing needed (plain `Artifact` + `ownerRootArtifact`)* | Creating a folder/item with default private root placement | Adding a separate custom folder/document table |

### Errors & refusals
- `422` from `validateNotRootArtifact`: trying to delete, rename, move, copy, or grant direct `ArtifactPermission` on an `ArtifactKind.root` container.
- `422` from `validateContainable` / `validateNoContainerCycle`: invalid container/child kind (`canContain`), cycle, depth > 50, or children > 500.
- `422` from `validatePlacementAccess`: `inherit` on a root placement, `tenant` on a `User`-owned container, cross-owner `move`, or removing an artifact's sole same-owner root placement.
- `403` from `validateArtifactPermission` / `validateArtifactPermissionGrant`: caller lacks required action or attempts to grant/modify a role above their own (`roleHeldVia`).

## 3. Everything that exists here, by class

### Class `artifacts`
- **ArtifactKind / canContain / isContainerKind / isRootKind / plainArtifactKinds / containerArtifactKinds / ARTIFACT_MAX_DEPTH / ARTIFACT_MAX_CHILDREN** `packages/shared/src/artifact/index.ts` [primitive] Kind catalog and containment caps (50 depth, 500 direct children) | Say: "can a folder hold a file", "is this artifact kind a container" | Use: `canContain(container.kind, child.kind)` | Reach: `import { canContain, isContainerKind, isRootKind } from '@template/shared/artifact'`
- **artifactResourcePermission / artifactPlacementResourcePermission / artifactPermissionResourcePermission** `packages/permissions/src/rebac/artifactResourcePermission.ts` [schema] ReBAC action rules for `db:Artifact`, `db:ArtifactPlacement`, and `db:ArtifactPermission` (using `@permissions(down)` on `artifactEffectivePermissions`, `roleHeldVia`, and `leave`) | Say: "who can read or edit an artifact", "placement visibility rules" | Use: `check(permix, 'artifact', hydrated, 'operate')` | Reach: `import { artifactResourcePermission } from '@template/permissions/rebac/artifactResourcePermission'`
- **ownerRootArtifact** `apps/api/src/hooks/ownerRootArtifact/hook.ts` [pattern] DB hook eagerly provisioning and caching each owner's `ArtifactKind.root` container | Say: "root folder for an owner", "provision owner root artifact" | Use: automatic on owner create/upsert/revive | Reach: `apps/api/src/hooks/ownerRootArtifact/hook.ts`
- **artifactTree hooks** `apps/api/src/hooks/artifactTree/hook.ts` [pattern] Maintains `ArtifactAncestor`, `ArtifactEffectivePermission`, `effectiveReadAccess`, `effectiveOperateAccess`, and `reparentOrphanedArtifacts` | Say: "keep artifact ancestors and effective permissions in sync", "reparent orphaned artifacts to root" | Use: automatic on placement/permission/artifact mutations | Reach: `apps/api/src/hooks/artifactTree/`
- **createArtifact / createArtifactPlacement / updateArtifactPlacement / moveArtifactPlacement / copyArtifact / deleteArtifactPlacement** `apps/api/src/modules/artifact/services/` [primitive] Sole sanctioned write services for artifacts and placements under `withArtifactOwnersLock` | Say: "place an artifact in a folder", "move a placement", "copy an artifact" | Use: `await createArtifactPlacement(...)` | Reach: `apps/api/src/modules/artifact/services/`
- **readArtifactDetail / includeArtifactDetail / accessibleArtifactWhere / ownerArtifactsQuery** `apps/api/src/modules/artifact/` [helper] 1-step neighborhood reader filtering placements via `hydrateMany('artifactPlacement', ...)` + `check()`, and SQL-reflected owner list queries | Say: "read artifact detail with placements and permissions", "list accessible artifacts for an owner" | Use: `await readArtifactDetail(c, artifact)` | Reach: `apps/api/src/modules/artifact/services/readArtifactDetail.ts`
- **transferArtifact** `apps/api/src/modules/inquiry/services/transferArtifact/index.ts` [pattern] Inquiry service transferring artifact ownership with optional `keepTracking` / `allowTracking` | Say: "transfer ownership of a file to another org" | Use: create Inquiry with `type: 'transferArtifact'` | Reach: `apps/api/src/modules/inquiry/services/transferArtifact/index.ts`

## 4. The specifics, in full

# Artifacts

<!-- toc:start -->

## Contents

- [What an artifact is](#what-an-artifact-is)
  - [Why: no orphans, no rug pulls](#why-no-orphans-no-rug-pulls)
- [Kinds](#kinds)
- [Placements](#placements)
- [Access](#access)
- [Ownership](#ownership)
- [Deleting](#deleting)
- [Navigating](#navigating)
- [Source map](#source-map)

<!-- toc:end -->

---

## What an artifact is

An **artifact** is anything that is owned, placed in containers, shared and made public: a file, a folder, a workspace root, and in forks other kinds. There is one table, `Artifact`, with an immutable `kind` (`ArtifactKind` Prisma enum). Whether a kind can hold children is determined from `packages/shared/src/artifact/index.ts` (`isContainerKind`, `isRootKind`, `canContain`). A kind with content of its own keeps its own tables (`file` → `File`, `FileVersion`).

Why one table: a grant, a placement, and an audit entry each have a single kind of target, and the same access rules serve folders, files and anything a fork adds. Follow-up tickets cover file storage/uploads (`tickets/FEAT-029-file-storage-and-versioning.md`), bindings/lazy-copy sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`), webhooks (`tickets/FEAT-031-artifact-webhooks.md`), and the browser UI (`tickets/FEAT-032-file-browser-ui.md`).

### Why: no orphans, no rug pulls

**Nothing gets lost by being organised.** File systems that let one item live in several places tend to strand it: remove it from the last folder that showed it and it still exists, still costs storage, and nobody can find it. Here every owner gets an eager `root` container (`ArtifactKind.root`, provisioned by the `ownerRootArtifact` DB hook on owner create/revive and cached per owner via `fetchThroughCache`), every item created in Drive starts with a placement, and removing an owned item from its last non-root container (or deleting that container) automatically reparents it back to the owner's root (`readAccess: 'private', operateAccess: 'private'`) via the `artifactTree:placement` DB hook (`reparentOrphanedArtifacts`). Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`AuditLog` retains full `before`/`after` history; reviving an artifact places it fresh at root via `REGENERATE_ON_REVIVE` without resurrecting old folder placements). Moving a placement never changes who owns it or crosses owners. Changing ownership is a separate, deliberate act (the `transferArtifact` Inquiry), so reorganising a folder can't silently hand bytes to someone else.

**Using something can't be pulled out from under you.** When you use an artifact (e.g. as a logo, avatar, or attachment via `ResourceBinding`), revoking your access or deleting the source repoints your use to a frozen copy you own (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`). The schema columns (`ResourceBinding`, `preserveOnRevoke`, `fromVersion`, `File.sourceFileId`) are in place for that phase.

| Problem | Use | Read | Signs you're bypassing it |
|---|---|---|---|
| A thing users own and share: "a file", "a folder", "a document", "something inside a workspace" | **`Artifact`** · model `packages/db/prisma/schema/artifact.prisma` — one row per thing, `kind` from `ArtifactKind` enum (`root`, `file`, `folder`) | § Kinds; `tickets/FEAT-009-file-management.md` | a new folder or document table with its own owner columns and its own permission table |
| What a kind may contain: "can a folder hold a folder" | **`canContain`** · `packages/shared/src/artifact/index.ts` — `isContainerKind`, `isRootKind`, `canContain`, `plainArtifactKinds`, `containerArtifactKinds`, `ARTIFACT_MAX_DEPTH`, `ARTIFACT_MAX_CHILDREN` | § Kinds | `if (artifact.kind === 'folder')` checks spread through services |
| Put something in a folder or at an owner's root, change placement access, move placement, copy artifact | **`ArtifactPlacement`** · model — written only through **`createArtifactPlacement`**, **`updateArtifactPlacement`**, **`moveArtifactPlacement`**, **`copyArtifact`**, **`createArtifact`**, **`deleteArtifactPlacement`** · services `apps/api/src/modules/artifact/services/` | § Placements | a `parentId` or materialized `path` column; `db.artifactPlacement.create` from a controller |
| Share with a person, an org, a space, a member or a customer; time-limited share; leave a share | **`ArtifactPermission`** · model — materialized onto inheriting descendants via **`ArtifactEffectivePermission`**; grantees read shares via `GET /{owner}/artifactPermissions` and leave via `DELETE /artifactPermission/:id` | § Access | a per-feature share table; a shared-with JSON column |
| Can this caller read / edit / manage / delete this artifact | **`validatePermission(action)`** · middleware + **`validateArtifactPermission`** / **`holdsOnRecord`** (`db:Artifact` and `db:ArtifactPlacement` in `packages/permissions/src/rebac/artifactResourcePermission.ts`, backed by materialized `Artifact.effectiveReadAccess`, `Artifact.effectiveOperateAccess`, and `ArtifactEffectivePermission`) | § Access | a custom permission walk outside `schemaMap`; skipping `db:ArtifactPlacement.read` when listing folder contents |
| Give an artifact to another user, org or space | **`transferArtifact`** · Inquiry service `apps/api/src/modules/inquiry/services/transferArtifact/` | § Ownership | rewriting `organizationId` on the row; copying the file and deleting the original |
| Read an artifact with its 1-step neighborhood (placements as artifact/container, permissions, effective permissions, bindings) | **`GET /artifact/:id`** (`artifactRead`, backed by `includeArtifactDetail` and `readArtifactDetail`, keeping Prisma relation names straight through) | § Navigating | joining placements, grants, and bindings by hand without the caller's view |
| Delete a folder, or delete a folder and its exclusive contents | **`DELETE /artifact/:id`** (`artifactDelete`), `artifactPlacementsAsContainer[].artifact.exclusive` on **`GET /artifact/:id`**, **`/v1/batch`** | § Deleting | a delete that walks a container's members and removes them; a bespoke delete-many endpoint |

---

## Kinds

```ts
// packages/shared/src/artifact/index.ts (mirrors enum ArtifactKind in artifact.prisma)
containerChildren = { folder: ['file', 'folder'] };
plainArtifactKinds = ['folder'];
```

`ArtifactKind.root` is the per-owner root container provisioned eagerly by `ownerRootArtifact` on owner create/upsert/revive, enforced unique per owner via partial unique indexes (`WHERE "kind" = 'root' AND "deletedAt" IS NULL`). A root container can hold any non-root kind, can never be placed inside another container, and cannot be deleted, renamed, moved, copied, or granted direct `ArtifactPermission`s via API (`422`). Owner soft-delete cascades still soft-delete the root container cleanly.

A fork adds kinds below the template marker in both `enum ArtifactKind` (`packages/db/prisma/schema/artifact.prisma`) and `packages/shared/src/artifact/index.ts`. `kind` is immutable after creation (`immutableFields`). The plain create routes (`{me,organization,space,organizationUser,spaceUser}CreateArtifact`) only create `plainArtifactKinds` (kinds without a content table).

**No versions on artifacts.** An artifact's history is its audit log (`Artifact`, `ArtifactPlacement` and `ArtifactPermission` are audit-enabled). Only a kind whose content is versioned keeps versions, on its own side table: today that is `file` → `FileVersion`.

---

## Placements

An `ArtifactPlacement` is a pure container → member edge (`containerArtifactId` NOT NULL, `artifactId` NOT NULL) that carries **placement access (`readAccess`: `inherit | private | tenant | public`; `operateAccess`: `inherit | private | tenant`)**. Containment organises AND controls access per placement; explicit per-principal grants (`ArtifactPermission`) stay on `Artifact`. Materialized tree state (`ArtifactAncestor`, `ArtifactEffectivePermission`, `Artifact.effectiveReadAccess`, and `Artifact.effectiveOperateAccess`, kept in sync by `artifactTree` hooks) flattens container inheritance to one hop for ReBAC. An artifact may sit in many containers, and so may a container ("compliance" under both "legal" and "operations").

**Cross-owner placements organise and reshare without inheriting.** Placing someone else's public or shared artifact into your root or folder sets `ArtifactAncestor.inherits = false` and never changes the target artifact's `effectiveReadAccess` or `effectiveOperateAccess` — so your `public` placement can never leak someone else's `private` artifact, and your `private` root placement of someone else's `public` artifact stays invisible to strangers until you flip that placement's `readAccess` to `public` (or `tenant` in an org/space). Handing ownership to another owner is still a transfer (§ Ownership).

**Per-owner root container (`ArtifactKind.root`).** Provisioned eagerly by `ownerRootArtifact` when an owner is created or revived. Creating an artifact without a `containerArtifactId` places it in the owner's `root` container (`readAccess: 'private', operateAccess: 'private'` by default; `inherit` is rejected on root placements with `422`, and `tenant` is rejected on `User`-owned containers with `422`). Removing an owned item from its last non-root container (or deleting that container) automatically reparents it back to the owner's root with `readAccess: 'private', operateAccess: 'private'` via the `artifactTree:placement` DB hook (`reparentOrphanedArtifacts`).

| Action | What it does | Needs |
|---|---|---|
| **place in container or at owner root** (`POST /artifact/:id/artifactPlacements`) | adds a placement (`containerArtifactId` for a folder, or `ownerModel` + owner keys for an owner's root; defaults to `inherit` in folders, `private` at root for both `readAccess` and `operateAccess`) | same owner: `manage` on artifact, `operate` on container (or owner `create` for root); cross owner: `read` on artifact, `operate` on container (or owner `create` for root) |
| **change placement access** (`PATCH /artifactPlacement/:id`) | updates `readAccess` and/or `operateAccess` (rejects `inherit` on root and `tenant` on `User`) | `manage` on container, plus `manage` on artifact if same-owner (or `read` on artifact if cross-owner) |
| **move placement** (`POST /artifactPlacement/:id/move`) | moves an existing placement in-place to another container owned by the **same owner** (omitting `targetContainerArtifactId` moves it to that owner's root); refuses cross-owner moves (`422` — create a new placement instead) | `operate` on source and target containers (`manage` on source when moving a `readAccess: 'private'` placement; `manage` on target when setting non-default `readAccess`/`operateAccess`), plus `manage` on artifact if same-owner (`read` if cross-owner) |
| **copy artifact** (`POST /artifact/:id/copy`) | a new artifact in `targetContainerArtifactId` or an owner root (`ownerModel` + owner keys, or omit both for the caller's personal root), with optional `name`; a file copy shares the source's bytes until the sweeper copies them (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`); a container is copied without its contents | `read` on the source, `operate` on the target container |
| **remove placement** (`DELETE /artifactPlacement/:id`) | hard-deletes a placement (refuses removing an artifact's sole same-owner root placement with `422` — use `DELETE /artifact/:id` to delete the artifact; removing the last non-root placement reparents the owned artifact back to its owner's root as `private`) | same-owner: `manage` on artifact, `operate` on container; cross-owner: `operate` on container (even if read access was later revoked) |

A placement is refused when the container's kind does not allow the child's kind (`canContain`), it would close a loop, it would nest deeper than `ARTIFACT_MAX_DEPTH` (50 non-root levels, longest path via `ArtifactAncestor`), or the container already holds `ARTIFACT_MAX_CHILDREN` (500) direct items.

**Locking & auditing.** Placement, access, permission, transfer, and delete writes hold `withArtifactOwnersLock` (`withOwnerLock(owner, 'containers')`, locked in deterministic order when multiple owners are involved) before locking rows with `db.findForUpdate`. Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`ParentEdgeRegistry.ArtifactPlacement` points to `containerArtifactId` so cross-owner placements audit under the container owner's tenant).

---

## Access

Artifact and placement authorization lives in `schemaMap` (`packages/permissions/src/rebac/artifactResourcePermission.ts`) using `@inixiative/permissions` `down` lists (`artifactEffectivePermissions`) plus `tenantPermissionRules`. Caller-reflected access (`artifactEffectiveRole`) lives in `packages/permissions/src/rebac/check.ts`.

**Access lives on `ArtifactPlacement` (`readAccess` + `operateAccess`)**, and **`Artifact.effectiveReadAccess`** (`ReadAccess`: `private` | `tenant` | `public`) + **`Artifact.effectiveOperateAccess`** (`OperateAccess`: `private` | `tenant`) (both in `NOOP_FIELDS` with direct cache invalidation) are materialized by `syncArtifactAncestors` as the most permissive values across the artifact's **same-owner** placements:

| `placement.readAccess` | Placement readability (`db:ArtifactPlacement.read`) | Contributes to same-owner `effectiveReadAccess` | Takes same-owner container's grants? |
|---|---|---|---|
| `inherit` *(folders only; `422` at root)* | readable by anyone who can read the container (and the target artifact) | container's `effectiveReadAccess` | yes |
| `public` | readable by any caller who can read the target artifact (in root, or inside a readable folder) | `public` | yes |
| `tenant` *(refused `422` on `User`)* | readable by members with `read` on the container's owning tenant + container owner/managers (and who can read the target artifact) | `tenant` | no (stops external grants from above) |
| `private` | only container owner/managers (and who can read the target artifact) | `private` | no |

`placement.operateAccess` (`inherit` | `private` | `tenant`; `public` is strictly read-only and never grants `operate`; `tenant` refused `422` on `User`) independently materializes `Artifact.effectiveOperateAccess`: when `'tenant'`, any caller with `operate` on the owning tenant (`member`+ on `Organization`/`Space`, including `OrganizationUser`/`SpaceUser` seats) holds `operate` (and by implication `read`) on the artifact. `readAccess: 'private', operateAccess: 'tenant'` is allowed (tenant `member`+ reads and operates; `viewer` gets `403`).

Removing an artifact from a `public` or `tenant` folder automatically drops its `effectiveReadAccess` / `effectiveOperateAccess` back to `private` (or the max of its remaining same-owner placements). Unplaced artifacts (0 placements) stay `private` on both.

**4-tier action ladder (`Role` → `Action`):**
- `read` (`viewer`): read artifact details, copy out, cross-owner place.
- `operate` (`member`): rename (`PATCH /artifact/:id` `name`), edit content, add/remove/create items inside a container.
- `manage` (`admin`): change placement `readAccess`/`operateAccess` (`PATCH /artifactPlacement/:id`), manage `ArtifactPermission` grants (capped at own role via `roleHeldVia`), move/place same-owner artifacts, create org/space artifacts.
- `own` / `delete` (`owner`): grant/revoke `owner`, transfer ownership, delete (+ org/space `owner` break-glass `delete` on `OrganizationUser`/`SpaceUser` artifacts).

**5-way ownership (`ArtifactOwnerModel`):** `User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser` — the same ownership model as `Project` and `Integration`:
- `User`: the user owns it (capped by User token role); `tenant` access is refused (`422`).
- `Organization` / `Space`: org/space owners hold `own` (`delete`), admins hold `manage` and create org/space artifacts; members access org/space artifacts via `ArtifactPermission`, `effectiveReadAccess` (`public` / `tenant`), `effectiveOperateAccess` (`tenant`), or `tenantPermissionRules`.
- `OrganizationUser` / `SpaceUser`: private member-owned workspace inside a tenant. The member owns and creates in it; the org/space owner has break-glass `read` and `delete` (no `manage`); admins and peers get `read` via `readAccess: 'tenant' | 'public'` and `operate` via `operateAccess: 'tenant'`, and get `403` on `private` ones. `tenantPermissionRules` skip private member-owned artifacts.

**Explicit grants (`ArtifactPermission`):** stay on `Artifact` (surviving folder moves) and are materialized onto inheriting descendants via `ArtifactEffectivePermission` (1 `down` jump from `Artifact`; see `tickets/AUTH-014-nested-down-list-walks.md`), with `expiresAt` evaluated live against `actor:Clock.now`. Denied access returns `403` (`404` only when the row does not exist). `db:ArtifactPermission` uses `roleHeldVia` so a grant can't be created, changed or revoked by someone whose access is below it, and defines `leave` so grantees can revoke themselves via `DELETE /artifactPermission/:id`.

Not in this cut: per-placement explicit user grants, row-level `permissionRules`, `Entitlement` targeting artifacts, `Integration` grantees, or Artifact webhooks (`tickets/FEAT-031-artifact-webhooks.md`).

---

## Ownership

Ownership never changes as a side effect. **`transferArtifact`** is an Inquiry from the current owner (a user, organization or space) to the receiver; whoever manages the owner it is leaving may send it.
- The receiver accepts or declines. On accept, under `withArtifactOwnersLock`, the artifact's owner changes, the artifact is placed in the receiver's `root` container with `readAccess: 'private', operateAccess: 'private'`, all old placements are hard-deleted, and all old grants are soft-deleted, so the receiver starts clean. Every step is in the audit log.
- If the sender asked to keep tracking it (`keepTracking`), the sender keeps a pointer: a `tracking` `ResourceBinding` on the sender plus a `viewer` grant. If the receiver refuses the pointer (`allowTracking: false`), the sender keeps a copy instead. Copies happen only then.
- Auto-approve is off for now (the receiver explicitly approves or declines).
- Only non-container artifacts transfer for now, one artifact per Inquiry.
- **Planned follow-ups:** transfer access modes (e.g., wipe all access vs preserve existing grants), supporting member workspaces (`OrganizationUser` / `SpaceUser`) as transfer sources and targets (e.g., a member/contractor turning in work to their org or space), and bulk send/accept UX in the UI (`tickets/FEAT-032-file-browser-ui.md`).

---

## Deleting

- **Deleting an artifact needs `delete`** (`own` on the artifact, or org/space `owner` break-glass on `OrganizationUser`/`SpaceUser` artifacts), and removes all its placements (`softDeleteCascade`). Root containers cannot be deleted via API (`422`).
- **Deleting a container deletes the container, never its contents.** Exclusive same-owner children are automatically reparented to the owner's `root` (`readAccess: 'private', operateAccess: 'private'`) by the `artifactTree:placement` hook (`reparentOrphanedArtifacts`).
- **Deleting the contents as well is a separate action.** `GET /artifact/:id` returns `artifactPlacementsAsContainer`, where each nested `artifact` carries an `exclusive` boolean (items that sit in this container and no other same-owner container). To delete them, send their `DELETE /api/v1/artifact/:id` requests through `POST /api/v1/batch/execute` with `strategy: 'transactionAll'` (one transaction, all or nothing), contents in the first round and the container in a later round: a caller whose access to the contents comes through the container loses it once the container is gone.
- Deleted artifacts' bytes are reclaimed by the orphan sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`).

---

## Navigating

Artifacts are a flat table of nodes; navigating a workspace tree is reading placements:

| View | Route |
|---|---|
| Owner's flat artifact list (paginated + `filterLens` + SQL access reflection on `effectiveReadAccess`/`effectiveOperateAccess`; excludes `root` containers; pass `search` / `searchFields` to filter; includes `artifactPermissions` for managers) | `GET /me/artifacts`, `/user/:id/artifacts`, `/organization/:id/artifacts`, `/space/:id/artifacts`, `/organizationUser/:id/artifacts`, `/spaceUser/:id/artifacts` |
| Owner's workspace root / placements (paginated; defaults to root placements — both owned items and external pins/reshares — with `placement.id`, `placement.readAccess`, `placement.operateAccess`, `artifact`, and `containerArtifact` inline; public-callable for public/tenant root reshares) | `GET /me/artifactPlacements`, `/user/:id/artifactPlacements`, `/organization/:id/artifactPlacements`, `/space/:id/artifactPlacements`, `/organizationUser/:id/artifactPlacements`, `/spaceUser/:id/artifactPlacements` |
| Shared with owner ("Shared with me": paginated active `ArtifactPermission` rows with each `artifact` inline, including `CustomerRelationship` shares) | `GET /me/artifactPermissions`, `/organization/:id/artifactPermissions`, `/space/:id/artifactPermissions`, `/organizationUser/:id/artifactPermissions`, `/spaceUser/:id/artifactPermissions` |
| Single artifact + 1-step neighborhood (scalar `effectiveReadAccess`, `effectiveOperateAccess`, `effectiveRole`, and exact Prisma relation names: `artifactPlacementsAsArtifact` with `containerArtifact` + `artifactPermissions` for managers, `artifactPlacementsAsContainer` with `artifact` + `exclusive` + `artifactPermissions` for managers, visible `resourceBindings`, and for managers `artifactPermissions` + `artifactEffectivePermissions`) | `GET /artifact/:id` |

`GET /artifact/:id` loads its 1-step relations (`includeArtifactDetail`) and filters them per-caller in `readArtifactDetail` using `hydrateMany('artifactPlacement', ...)` (enforcing `db:ArtifactPlacement.read` on every placement via real `check()` and ReBAC `db:User`/`db:Organization`/`db:Space` on bindings) without renaming Prisma relations.

No frontend is built yet (`tickets/FEAT-032-file-browser-ui.md`).

---

## Source map

| Concern | Path |
|---|---|
| Schema | `packages/db/prisma/schema/{artifact,artifactAncestor,artifactEffectivePermission,artifactPlacement,artifactPermission,file,fileVersion,resourceBinding}.prisma` |
| Kind catalog & caps | `packages/shared/src/artifact/index.ts` |
| ReBAC rules & access helpers | `packages/permissions/src/permix.ts`, `packages/permissions/src/rebac/{artifactResourcePermission,check}.ts` |
| Validations | `apps/api/src/modules/artifact/validations/{validateArtifactPermission,validateArtifactPermissionGrant,validateNotRootArtifact,validateContainable,validatePlacementAccess,validateNoContainerCycle,validatePlacementPermissions,validateArtifactCreateAtOwner}.ts` |
| Materialized tree & root hooks | `apps/api/src/hooks/ownerRootArtifact/hook.ts`, `apps/api/src/hooks/artifactTree/{hook,fetchArtifactTreeAround,syncAncestors,syncJoinRows,reparentOrphanedArtifacts,syncArtifactAncestors,syncPermissionDescendants}.ts` |
| Placements & creation | `apps/api/src/modules/artifact/services/{createArtifact,createArtifactPlacement,updateArtifactPlacement,moveArtifactPlacement,copyArtifact,deleteArtifactPlacement,artifactPlacementUtils,artifactOwner}.ts` |
| Navigation & shared | `apps/api/src/modules/artifact/queries/{artifactIncludes,accessibleArtifactWhere,ownerArtifactsQuery}.ts`, `apps/api/src/modules/artifact/services/readArtifactDetail.ts`, `apps/api/src/modules/artifactPermission/queries/sharedWithOwnerWhere.ts`, `apps/api/src/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery.ts` |
| Ownership | `apps/api/src/modules/inquiry/services/transferArtifact/` |
| Deleting | `apps/api/src/modules/artifact/controllers/artifactDelete.ts` |
| Routes | `apps/api/src/modules/{artifact,artifactPlacement,artifactPermission}/`, `{me,organization,space,organizationUser,spaceUser}{Create,ReadMany}Artifact`, `userReadManyArtifacts`, `{me,user,organization,space,organizationUser,spaceUser}ReadManyArtifactPlacements`, `{me,organization,space,organizationUser,spaceUser}ReadManyArtifactPermissions` |

### 4a. Doc sections

- `docs/claude/ARTIFACTS.md`: What an artifact is; Kinds; Placements; Access; Ownership; Deleting; Navigating; Source map

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § What an artifact is

#### What an artifact is

An **artifact** is anything that is owned, placed in containers, shared and made public: a file, a folder, a workspace root, and in forks other kinds. There is one table, `Artifact`, with an immutable `kind` (`ArtifactKind` Prisma enum). Whether a kind can hold children is determined from `packages/shared/src/artifact/artifactKinds.ts` (`isContainerKind`, `isRootKind`, `canContain`). A kind with versioned content hangs its snapshot table directly off `Artifact` (`file` → `FileVersion`).

Why one table: a grant, a placement, and an audit entry each have a single kind of target, and the same access rules serve folders, files and anything a fork adds. Follow-up tickets cover bindings/copy-on-revoke/orphan sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`), webhooks (`tickets/FEAT-031-artifact-webhooks.md`), and the browser UI (`tickets/FEAT-032-file-browser-ui.md`).

##### Why: no orphans, no rug pulls

**Nothing gets lost by being organised.** File systems that let one item live in several places tend to strand it: remove it from the last folder that showed it and it still exists, still costs storage, and nobody can find it. Here every owner gets an eager `root` container (`ArtifactKind.root`, provisioned by the `ownerRootArtifact` DB hook on owner create/revive and cached per owner via `fetchThroughCache`), every item created in Drive starts with a placement, and removing an owned item from its last non-root container (or deleting that container) automatically reparents it back to the owner's root (`readAccess: 'private', operateAccess: 'private'`) via the `artifactTree:placement` DB hook (`reparentOrphanedArtifacts`). Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`AuditLog` retains full `before`/`after` history; reviving an artifact places it fresh at root via `REGENERATE_ON_REVIVE` without resurrecting old folder placements). Moving a placement never changes who owns it or crosses owners. Changing ownership is a separate, deliberate act (the `transferArtifact` Inquiry), so reorganising a folder can't silently hand bytes to someone else.

**Using something can't be pulled out from under you.** When you use an artifact (e.g. as a logo, avatar, or attachment via `ResourceBinding`), revoking your access or deleting the source repoints your use to a frozen copy you own (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`). The schema columns (`ResourceBinding`, `preserveOnRevoke`, `fromVersion`) are in place for that phase, and copies write immediately `active` `FileVersion` rows referencing immutable refcounted S3 keys.

| Problem | Use | Read | Signs you're bypassing it |
|---|---|---|---|
| A thing users own and share: "a file", "a folder", "a document", "something inside a workspace" | **`Artifact`** · model `packages/db/prisma/schema/artifact.prisma` — one row per thing, `kind` from `ArtifactKind` enum (`root`, `file`, `folder`) | § Kinds; `tickets/FEAT-009-file-management.md` | a new folder or document table with its own owner columns and its own permission table |
| What a kind may contain: "can a folder hold a folder" | **`canContain`** · `packages/shared/src/artifact/artifactKinds.ts` — `isContainerKind`, `isRootKind`, `canContain`, `creatableArtifactKinds`, `containerArtifactKinds`, `ARTIFACT_MAX_DEPTH`, `ARTIFACT_MAX_CHILDREN` | § Kinds | `if (artifact.kind === 'folder')` checks spread through services |
| Put something in a folder or at an owner's root, change placement access, move placement, copy artifact | **`ArtifactPlacement`** · model — written only through **`createArtifactPlacement`**, **`updateArtifactPlacement`**, **`moveArtifactPlacement`**, **`copyArtifact`**, **`createArtifact`**, **`deleteArtifactPlacement`** · services `apps/api/src/modules/artifact/services/` | § Placements | a `parentId` or materialized `path` column; `db.artifactPlacement.create` from a controller |
| Share with a person, an org, a space, a member, or both parties to a customer relationship; time-limited share; leave a share | **`ArtifactPermission`** · model — materialized onto inheriting descendants via **`ArtifactEffectivePermission`**; grantees read shares via `GET /{owner}/artifactPermissions` and leave via `DELETE /artifactPermission/:id` | § Access | a per-feature share table; a shared-with JSON column |
| Can this caller read / edit / manage / delete this artifact | the route's declared **`permission`** + **`validateRecordPermission`** (`db:Artifact` and `db:ArtifactPlacement` in `packages/permissions/src/rebac/artifactResourcePermission.ts`, backed by materialized `Artifact.effectiveReadAccess`, `Artifact.effectiveOperateAccess`, and `ArtifactEffectivePermission`) | § Access | a custom permission walk outside `schemaMap`; skipping `db:ArtifactPlacement.read` when listing folder contents |
| Give an artifact to another user, org or space | **`transferArtifact`** · Inquiry service `apps/api/src/modules/inquiry/services/transferArtifact/` | § Ownership | rewriting `organizationId` on the row; copying the file and deleting the original |
| Read an artifact with its 1-step neighborhood (placements as artifact/container, permissions, effective permissions, bindings) | **`GET /artifact/:id`** (`artifactRead`, backed by `includeArtifactDetail` and `readArtifactDetail`, keeping Prisma relation names straight through) | § Navigating | joining placements, grants, and bindings by hand without the caller's view |
| Delete a folder, or delete a folder and its exclusive contents | **`DELETE /artifact/:id`** (`artifactDelete`), `artifactPlacementsAsContainer[].artifact.exclusive` on **`GET /artifact/:id`**, **`/v1/batch`** | § Deleting | a delete that walks a container's members and removes them; a bespoke delete-many endpoint |

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Kinds

#### Kinds

```ts
// packages/shared/src/artifact/artifactKinds.ts (mirrors enum ArtifactKind in artifact.prisma)
containerChildren = { folder: ['file', 'folder'] };
creatableArtifactKinds = ['folder', 'file'];
```

`ArtifactKind.root` is the per-owner root container provisioned eagerly by `ownerRootArtifact` on owner create/upsert/revive, enforced unique per owner via partial unique indexes (`WHERE "kind" = 'root' AND "deletedAt" IS NULL`). A root container can hold any non-root kind, can never be placed inside another container, and cannot be deleted, renamed, moved, copied, or granted direct `ArtifactPermission`s via API (`422`). Owner soft-delete cascades still soft-delete the root container cleanly.

A fork adds each kind below the template marker in `enum ArtifactKind` (`packages/db/prisma/schema/artifact.prisma`). Declare allowed children for a new container in `containerChildren` in `packages/shared/src/artifact/artifactKinds.ts`. `kind` is immutable after creation (`immutableFields`). The owner create routes (`{me,organization,space,organizationUser,spaceUser}CreateArtifact`) create `creatableArtifactKinds` (`folder`, `file`). File bytes are uploaded and versioned through `POST /v1/artifact/{id}/fileVersions` → S3 presigned POST (`uploads/{fileVersionId}`) → `POST /v1/fileVersion/{id}/confirm` (copy-then-verify into an immutable `objects/{uuid}` key, serialized per version ID), reverted via `POST /v1/fileVersion/{id}/revert`, listed inline on `GET /v1/artifact/{id}` (`fileVersions`, active-only, newest-first, filtered by `fromVersion` — non-active rows stay hidden so `fileVersions[0]` is always the current downloadable version and abandoned uploads do not clutter history until FEAT-030's sweeper lands), and downloaded via `GET /v1/artifact/{id}/download` (latest active) or `GET /v1/fileVersion/{id}/download` (specific version) via short-lived presigned GETs for both authenticated and anonymous `public` callers. `FileVersion.version` auto-increments per artifact in the `fileVersionNumber` before-create DB hook, and each `FileVersion` carries an optional `description` note accepted on init and revert and preserved on copy.

**No versions on artifacts.** An artifact's history is its audit log (`Artifact`, `ArtifactPlacement`, `ArtifactPermission`, and `FileVersion` are audit-enabled). Only a kind whose content is versioned keeps snapshots on its own table: today that is `file` → `FileVersion` (1-hop child of `Artifact`).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Placements

#### Placements

An `ArtifactPlacement` is a pure container → member edge (`containerArtifactId` NOT NULL, `artifactId` NOT NULL) that carries **placement access (`readAccess`: `inherit | private | tenant | public`; `operateAccess`: `inherit | private | tenant`)**. Containment organises AND controls access per placement; explicit per-principal grants (`ArtifactPermission`) stay on `Artifact`. Materialized tree state (`ArtifactAncestor`, `ArtifactEffectivePermission`, `Artifact.effectiveReadAccess`, and `Artifact.effectiveOperateAccess`, kept in sync by `artifactTree` hooks) flattens container inheritance to one hop for ReBAC. An artifact may sit in many containers, and so may a container ("compliance" under both "legal" and "operations").

**Cross-owner placements organise and reshare without inheriting.** Placing someone else's public or shared artifact into your root or folder sets `ArtifactAncestor.inherits = false` and never changes the target artifact's `effectiveReadAccess` or `effectiveOperateAccess` — so your `public` placement can never leak someone else's `private` artifact, and your `private` root placement of someone else's `public` artifact stays invisible to strangers until you flip that placement's `readAccess` to `public` (or `tenant` in an org/space). Handing ownership to another owner is still a transfer (§ Ownership).

**Per-owner root container (`ArtifactKind.root`).** Provisioned eagerly by `ownerRootArtifact` when an owner is created or revived. Creating an artifact without a `containerArtifactId` places it in the owner's `root` container (`readAccess: 'private', operateAccess: 'private'` by default; `inherit` is rejected on root placements with `422`, and `tenant` is rejected on `User`-owned containers with `422`). Removing an owned item from its last non-root container (or deleting that container) automatically reparents it back to the owner's root with `readAccess: 'private', operateAccess: 'private'` via the `artifactTree:placement` DB hook (`reparentOrphanedArtifacts`).

| Action | What it does | Needs |
|---|---|---|
| **place in container or at owner root** (`POST /artifact/:id/artifactPlacements`) | adds a placement (`containerArtifactId` for a folder, or `ownerModel` + owner keys for an owner's root; defaults to `inherit` in folders, `private` at root for both `readAccess` and `operateAccess`) | same owner: `manage` on artifact, `operate` on container (or owner `create` for root); cross owner: `read` on artifact, `operate` on container (or owner `create` for root) |
| **change placement access** (`PATCH /artifactPlacement/:id`) | updates `readAccess` and/or `operateAccess` (rejects `inherit` on root and `tenant` on `User`) | `manage` on container, plus `manage` on artifact if same-owner (or `read` on artifact if cross-owner) |
| **move placement** (`POST /artifactPlacement/:id/move`) | moves an existing placement in-place to another container owned by the **same owner** (omitting `targetContainerArtifactId` moves it to that owner's root); refuses cross-owner moves (`422` — create a new placement instead) | `operate` on source and target containers (`manage` on source when moving a `readAccess: 'private'` placement; `manage` on target when setting non-default `readAccess`/`operateAccess`), plus `manage` on artifact if same-owner (`read` if cross-owner) |
| **copy artifact** (`POST /artifact/:id/copy`) | a new artifact in `targetContainerArtifactId` or an owner root (`ownerModel` + owner keys, or omit both for the caller's personal root), with optional `name` and `includeHistory` (default `false`); by default a file copy creates a fresh `v1` from the latest active version (`>= artifactMinimumReadableVersion`), or with `includeHistory: true` preserves all readable active versions sharing the source's immutable object keys; a container is copied without its contents | `read` on the source, `operate` on the target container |
| **remove placement** (`DELETE /artifactPlacement/:id`) | hard-deletes a placement (refuses removing an artifact's sole same-owner root placement with `422` — use `DELETE /artifact/:id` to delete the artifact; removing the last non-root placement reparents the owned artifact back to its owner's root as `private`) | same-owner: `manage` on artifact, `operate` on container; cross-owner: `operate` on container (even if read access was later revoked) |

A placement is refused when the container's kind does not allow the child's kind (`canContain`), it would close a loop, it would nest deeper than `ARTIFACT_MAX_DEPTH` (50 non-root levels, longest path via `ArtifactAncestor`), or the container already holds `ARTIFACT_MAX_CHILDREN` (500) direct items.

**Locking & auditing.** Placement, access, permission, transfer, and delete writes hold `withArtifactOwnersLock` (`withOwnerLock(owner, 'containers')`, locked in deterministic order when multiple owners are involved) before locking rows with `db.findForUpdate`. Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`ParentEdgeRegistry.ArtifactPlacement` points to `containerArtifactId` so cross-owner placements audit under the container owner's tenant).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Access

#### Access

Artifact and placement authorization lives in `schemaMap` (`packages/permissions/src/rebac/artifactResourcePermission.ts`) using `@inixiative/permissions` `down` lists (`artifactEffectivePermissions`) plus `tenantPermissionRules`. Caller-reflected access (`artifactEffectiveRole`, `artifactMinimumReadableVersion`) lives in `packages/permissions/src/rebac/artifactAccess.ts`.

**Access lives on `ArtifactPlacement` (`readAccess` + `operateAccess`)**, and **`Artifact.effectiveReadAccess`** (`ReadAccess`: `private` | `tenant` | `public`) + **`Artifact.effectiveOperateAccess`** (`OperateAccess`: `private` | `tenant`) (both in `NOOP_FIELDS` with direct cache invalidation) are materialized by `syncArtifactAncestors` as the most permissive values across the artifact's **same-owner** placements:

| `placement.readAccess` | Placement readability (`db:ArtifactPlacement.read`) | Contributes to same-owner `effectiveReadAccess` | Takes same-owner container's grants? |
|---|---|---|---|
| `inherit` *(folders only; `422` at root)* | readable by anyone who can read the container (and the target artifact) | container's `effectiveReadAccess` | yes |
| `public` | readable by any caller who can read the target artifact (in root, or inside a readable folder) | `public` | yes |
| `tenant` *(refused `422` on `User`)* | readable by members with `read` on the container's owning tenant + container owner/managers (and who can read the target artifact) | `tenant` | no (stops external grants from above) |
| `private` | only container owner/managers (and who can read the target artifact) | `private` | no |

`placement.operateAccess` (`inherit` | `private` | `tenant`; `public` is strictly read-only and never grants `operate`; `tenant` refused `422` on `User`) independently materializes `Artifact.effectiveOperateAccess`: when `'tenant'`, any caller with `operate` on the owning tenant (`member`+ on `Organization`/`Space`, including `OrganizationUser`/`SpaceUser` seats) holds `operate` (and by implication `read`) on the artifact. `readAccess: 'private', operateAccess: 'tenant'` is allowed (tenant `member`+ reads and operates; `viewer` gets `403`).

Removing an artifact from a `public` or `tenant` folder automatically drops its `effectiveReadAccess` / `effectiveOperateAccess` back to `private` (or the max of its remaining same-owner placements). Unplaced artifacts (0 placements) stay `private` on both.

**4-tier action ladder (`Role` → `Action`):**
- `read` (`viewer`): read artifact details, copy out, cross-owner place.
- `operate` (`member`): rename (`PATCH /artifact/:id` `name`), edit content, add/remove/create items inside a container.
- `manage` (`admin`): change placement `readAccess`/`operateAccess` (`PATCH /artifactPlacement/:id`), manage `ArtifactPermission` grants (capped at own role via `roleHeldVia`), move/place same-owner artifacts, create org/space artifacts.
- `own` / `delete` (`owner`): grant/revoke `owner`, transfer ownership, delete (+ org/space `owner` break-glass `delete` on `OrganizationUser`/`SpaceUser` artifacts).

**5-way ownership (`ArtifactOwnerModel`):** `User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser` — the same ownership model as `Project` and `Integration`:
- `User`: the user owns it (capped by User token role); `tenant` access is refused (`422`).
- `Organization` / `Space`: org/space owners hold `own` (`delete`), admins hold `manage` and create org/space artifacts; members access org/space artifacts via `ArtifactPermission`, `effectiveReadAccess` (`public` / `tenant`), `effectiveOperateAccess` (`tenant`), or `tenantPermissionRules`.
- `OrganizationUser` / `SpaceUser`: private member-owned workspace inside a tenant. The member owns and creates in it; the org/space owner has break-glass `read` and `delete` (no `manage`); admins and peers get `read` via `readAccess: 'tenant' | 'public'` and `operate` via `operateAccess: 'tenant'`, and get `403` on `private` ones. `tenantPermissionRules` skip private member-owned artifacts.

**Explicit grants (`ArtifactPermission`):** stay on `Artifact` (surviving folder moves) and are materialized onto inheriting descendants via `ArtifactEffectivePermission` (1 `down` jump from `Artifact`; see `tickets/AUTH-014-nested-down-list-walks.md`), with `expiresAt` evaluated live against `actor:Clock.now`. Denied access returns `403` (`404` only when the row does not exist). `db:ArtifactPermission` uses `roleHeldVia` so a grant can't be created, changed or revoked by someone whose access is below it, and defines `leave` so grantees can revoke themselves via `DELETE /artifactPermission/:id`.

**Sharing directly, or through a customer relationship.** An `ArtifactPermission`'s grantee is either a user, organization, space or member, or a `CustomerRelationship`, whose two parties are its customer and its provider:

| | Directly | Through the customer relationship |
|---|---|---|
| Means | "Acme may see this" | "Acme may see this while we do business" |
| Who may share | anyone who manages the artifact | the same, and they must also manage a party to the relationship |
| Who receives | the grantee | both parties; each one's "shared with" list leaves out its own artifacts |
| When the relationship ends | nothing changes | the share ends with it |

Why both: with direct shares alone, ending a relationship means finding and removing each share by hand; with relationship shares alone, nobody could share outside a relationship. Why a sharer must manage a party: an outsider who knows a relationship's id may not put files in front of its parties.

- Both parties come from [`partyActions`](PERMISSIONS.md) on `db:CustomerRelationship` (`customerRelationshipShares.test.ts`).
- "Both" includes the sharer's side: a private artifact shared through a relationship also opens to the sharer's own organization, at the role given.
- Changing a share takes what creating it takes. Removing one does not take managing a party, so a sharer who no longer manages one can still take it back. Either party leaves one with `manage` on that party.

Not in this cut: per-placement explicit user grants, row-level `permissionRules`, `Entitlement` targeting artifacts, `Integration` grantees, or Artifact webhooks (`tickets/FEAT-031-artifact-webhooks.md`).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Ownership

#### Ownership

Ownership never changes as a side effect. **`transferArtifact`** is an Inquiry from the current owner (a user, organization or space) to the receiver; whoever manages the owner it is leaving may send it.
- The receiver accepts or declines. On accept, under `withArtifactOwnersLock`, the artifact's owner changes, the artifact is placed in the receiver's `root` container with `readAccess: 'private', operateAccess: 'private'`, all old placements are hard-deleted, and all old grants are soft-deleted, so the receiver starts clean. Every step is in the audit log.
- If the sender asked to keep tracking it (`keepTracking`), the sender keeps a pointer: a `tracking` `ResourceBinding` on the sender plus a `viewer` grant. If the receiver refuses the pointer (`allowTracking: false`), the sender keeps a copy instead. Copies happen only then.
- Auto-approve is off for now (the receiver explicitly approves or declines).
- Only non-container artifacts transfer for now, one artifact per Inquiry.
- **Planned follow-ups:** transfer access modes (e.g., wipe all access vs preserve existing grants), supporting member workspaces (`OrganizationUser` / `SpaceUser`) as transfer sources and targets (e.g., a member/contractor turning in work to their org or space), and bulk send/accept UX in the UI (`tickets/FEAT-032-file-browser-ui.md`).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Deleting

#### Deleting

- **Deleting an artifact needs `delete`** (`own` on the artifact, or org/space `owner` break-glass on `OrganizationUser`/`SpaceUser` artifacts), and removes all its placements (`softDeleteCascade`). Root containers cannot be deleted via API (`422`).
- **Deleting a container deletes the container, never its contents.** Exclusive same-owner children are automatically reparented to the owner's `root` (`readAccess: 'private', operateAccess: 'private'`) by the `artifactTree:placement` hook (`reparentOrphanedArtifacts`).
- **Deleting the contents as well is a separate action.** `GET /artifact/:id` returns `artifactPlacementsAsContainer`, where each nested `artifact` carries an `exclusive` boolean (items that sit in this container and no other same-owner container). To delete them, send their `DELETE /api/v1/artifact/:id` requests through `POST /api/v1/batch/execute` with `strategy: 'transactionAll'` (one transaction, all or nothing), contents in the first round and the container in a later round: a caller whose access to the contents comes through the container loses it once the container is gone.
- Deleted artifacts' bytes are reclaimed by the orphan sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Navigating

#### Navigating

Artifacts are a flat table of nodes; navigating a workspace tree is reading placements:

| View | Route |
|---|---|
| Owner's flat artifact list (paginated + `filterLens` + SQL access reflection on `effectiveReadAccess`/`effectiveOperateAccess`; excludes `root` containers; pass `search` / `searchFields` to filter; includes `artifactPermissions` for managers) | `GET /me/artifacts`, `/user/:id/artifacts`, `/organization/:id/artifacts`, `/space/:id/artifacts`, `/organizationUser/:id/artifacts`, `/spaceUser/:id/artifacts` |
| Owner's workspace root / placements (paginated; defaults to root placements — both owned items and external pins/reshares — with `placement.id`, `placement.readAccess`, `placement.operateAccess`, `artifact`, and `containerArtifact` inline; public-callable for public/tenant root reshares) | `GET /me/artifactPlacements`, `/user/:id/artifactPlacements`, `/organization/:id/artifactPlacements`, `/space/:id/artifactPlacements`, `/organizationUser/:id/artifactPlacements`, `/spaceUser/:id/artifactPlacements` |
| Shared with owner ("Shared with me": paginated active `ArtifactPermission` rows with each `artifact` inline, including `CustomerRelationship` shares) | `GET /me/artifactPermissions`, `/organization/:id/artifactPermissions`, `/space/:id/artifactPermissions`, `/organizationUser/:id/artifactPermissions`, `/spaceUser/:id/artifactPermissions` |
| Single artifact + 1-step neighborhood (scalar `effectiveReadAccess`, `effectiveOperateAccess`, `effectiveRole`, and exact Prisma relation names: `artifactPlacementsAsArtifact` with `containerArtifact` + `artifactPermissions` for managers, `artifactPlacementsAsContainer` with `artifact` + `exclusive` + `artifactPermissions` for managers, visible `resourceBindings`, active `fileVersions` filtered by `fromVersion`, and for managers `artifactPermissions` + `artifactEffectivePermissions`) | `GET /artifact/:id` |

`GET /artifact/:id` loads its 1-step relations (`includeArtifactDetail`) and filters them per-caller in `readArtifactDetail` using `hydrateMany('artifactPlacement', ...)` (enforcing `db:ArtifactPlacement.read` on every placement via real `check()` and ReBAC `db:User`/`db:Organization`/`db:Space` on bindings) without renaming Prisma relations.

No frontend is built yet (`tickets/FEAT-032-file-browser-ui.md`).

---

<!-- unit doc:docs/claude/ARTIFACTS.md -->
**Source:** `docs/claude/ARTIFACTS.md` § Source map

#### Source map

| Concern | Path |
|---|---|
| Schema | `packages/db/prisma/schema/{artifact,artifactAncestor,artifactEffectivePermission,artifactPlacement,artifactPermission,fileVersion,resourceBinding}.prisma` |
| Kind catalog & file constants | `packages/shared/src/artifact/{artifactKinds,fileConstants}.ts` |
| ReBAC rules, transitions & access helpers | `packages/permissions/src/rebac/{artifactResourcePermission,artifactAccess,admittedRecords,admittedActors}.ts`, `packages/permissions/src/transitions/fileVersionTransitions.ts` |
| Validations | `apps/api/src/modules/artifact/validations/{validateArtifactPermissionGrant,validateFileArtifact,validateNotRootArtifact,validateContainable,validatePlacementAccess,validateNoContainerCycle,validatePlacementPermissions}.ts` |
| Materialized tree, version numbering & root hooks | `apps/api/src/hooks/ownerRootArtifact/hook.ts`, `apps/api/src/hooks/fileVersionNumber/hook.ts`, `apps/api/src/hooks/artifactTree/{hook,fetchArtifactTreeAround,syncAncestors,syncJoinRows,reparentOrphanedArtifacts,syncArtifactAncestors,syncPermissionDescendants}.ts` |
| Placements, creation & file versions | `apps/api/src/modules/artifact/services/{createArtifact,createArtifactPlacement,updateArtifactPlacement,moveArtifactPlacement,copyArtifact,deleteArtifactPlacement,artifactPlacementUtils,artifactOwner}.ts`, `apps/api/src/modules/fileVersion/services/{fileVersionUtils,createFileVersion,confirmFileVersion,revertFileVersion,downloadFile}.ts` |
| Navigation & shared | `apps/api/src/lib/prisma/admittedRecordsWhere.ts`, `apps/api/src/modules/artifact/queries/{artifactIncludes,ownerArtifactsQuery}.ts`, `apps/api/src/modules/artifact/services/readArtifactDetail.ts`, `apps/api/src/modules/artifactPermission/queries/ownerArtifactPermissionsQuery.ts`, `apps/api/src/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery.ts` |
| Ownership | `apps/api/src/modules/inquiry/services/transferArtifact/` |
| Deleting | `apps/api/src/modules/artifact/controllers/artifactDelete.ts` |
| Routes | `apps/api/src/modules/{artifact,artifactPlacement,artifactPermission,fileVersion}/`, `{me,organization,space,organizationUser,spaceUser}{Create,ReadMany}Artifact`, `userReadManyArtifacts`, `{me,user,organization,space,organizationUser,spaceUser}ReadManyArtifactPlacements`, `{me,organization,space,organizationUser,spaceUser}ReadManyArtifactPermissions` |

### 4b. Code entries

- **ARTIFACT_MAX_DEPTH** `packages/shared/src/artifact/artifactKinds.ts#ARTIFACT_MAX_DEPTH` export const ARTIFACT_MAX_DEPTH = 50;
- **ARTIFACT_MAX_CHILDREN** `packages/shared/src/artifact/artifactKinds.ts#ARTIFACT_MAX_CHILDREN` export const ARTIFACT_MAX_CHILDREN = 500;
- **containerChildren** `packages/shared/src/artifact/artifactKinds.ts#containerChildren` const containerChildren: Partial<Record<ArtifactKind, readonly ArtifactKind[]>> = {
- **creatableArtifactKinds** `packages/shared/src/artifact/artifactKinds.ts#creatableArtifactKinds` Kinds created directly via owner artifact create routes (`POST /v1/{owner}/artifacts`).
- **containerArtifactKinds** `packages/shared/src/artifact/artifactKinds.ts#containerArtifactKinds` export const containerArtifactKinds: ArtifactKind[] = [
- **isRootKind** `packages/shared/src/artifact/artifactKinds.ts#isRootKind` export const isRootKind = (kind: ArtifactKind): boolean => kind === 'root';
- **isContainerKind** `packages/shared/src/artifact/artifactKinds.ts#isContainerKind` export const isContainerKind = (kind: ArtifactKind): boolean =>
- **canContain** `packages/shared/src/artifact/artifactKinds.ts#canContain` export const canContain = (containerKind: ArtifactKind, childKind: ArtifactKind): boolean => {
- **Artifact** `packages/db/prisma/schema/artifact.prisma#Artifact` model Artifact {
- **ArtifactKind** `packages/db/prisma/schema/artifact.prisma#ArtifactKind` enum ArtifactKind {
- **ArtifactOwnerModel** `packages/db/prisma/schema/artifact.prisma#ArtifactOwnerModel` enum ArtifactOwnerModel {
- **artifactResourcePermission** `packages/permissions/src/rebac/artifactResourcePermission.ts#artifactResourcePermission` export const artifactResourcePermission: ResourcePermission = {
- **artifactPermissionResourcePermission** `packages/permissions/src/rebac/artifactResourcePermission.ts#artifactPermissionResourcePermission` export const artifactPermissionResourcePermission: ResourcePermission = {
- **artifactPlacementResourcePermission** `packages/permissions/src/rebac/artifactResourcePermission.ts#artifactPlacementResourcePermission` export const artifactPlacementResourcePermission: ResourcePermission = {
- **artifactEffectiveRole** `packages/permissions/src/rebac/artifactAccess.ts#artifactEffectiveRole` export const artifactEffectiveRole = (permix: Permix, hydrated: HydratedRecord): Role | null => {
- **HydratedEffectivePermission** `packages/permissions/src/rebac/artifactAccess.ts#HydratedEffectivePermission` type HydratedEffectivePermission = {
- **artifactMinimumReadableVersion** `packages/permissions/src/rebac/artifactAccess.ts#artifactMinimumReadableVersion` export const artifactMinimumReadableVersion = (
- **fileVersionTransitions** `packages/permissions/src/transitions/fileVersionTransitions.ts#fileVersionTransitions` export const fileVersionTransitions: Record<string, Action> = {
- **registerOwnerRootArtifactHook** `apps/api/src/hooks/ownerRootArtifact/hook.ts#registerOwnerRootArtifactHook` export const registerOwnerRootArtifactHook = () => {
- **registerFileVersionNumberHook** `apps/api/src/hooks/fileVersionNumber/hook.ts#registerFileVersionNumberHook` export const registerFileVersionNumberHook = () => {
- **readArtifactDetail** `apps/api/src/modules/artifact/services/readArtifactDetail.ts#readArtifactDetail` export const readArtifactDetail = async (c: Context<AppEnv>, artifact: Artifact) => {
- **ownerArtifactPermissionsQuery** `apps/api/src/modules/artifactPermission/queries/ownerArtifactPermissionsQuery.ts#ownerArtifactPermissionsQuery` export const ownerArtifactPermissionsQuery = (
- **ownerArtifactPlacementsWhere** `apps/api/src/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery.ts#ownerArtifactPlacementsWhere` const ownerArtifactPlacementsWhere = async (
- **ownerArtifactPlacementsQuery** `apps/api/src/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery.ts#ownerArtifactPlacementsQuery` export const ownerArtifactPlacementsQuery = async (
