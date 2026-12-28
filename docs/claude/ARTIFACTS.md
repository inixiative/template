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
- [Bindings](#bindings)
- [Source map](#source-map)

<!-- toc:end -->

---

## What an artifact is

An **artifact** is anything that is owned, placed in containers, shared and made public: a file, a folder, a workspace root, and in forks other kinds. There is one table, `Artifact`, with an immutable `kind` (`ArtifactKind` Prisma enum). Whether a kind can hold children is determined from `packages/shared/src/artifact/artifactKinds.ts` (`isContainerKind`, `isRootKind`, `canContain`). A kind with versioned content hangs its snapshot table directly off `Artifact` (`file` → `FileVersion`).

Why one table: a grant, a placement, and an audit entry each have a single kind of target, and the same access rules serve folders, files and anything a fork adds. Follow-up tickets cover bindings/copy-on-revoke/orphan sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`), webhooks (`tickets/FEAT-031-artifact-webhooks.md`), and the browser UI (`tickets/FEAT-032-file-browser-ui.md`).

### Why: no orphans, no rug pulls

**Nothing gets lost by being organised.** File systems that let one item live in several places tend to strand it: remove it from the last folder that showed it and it still exists, still costs storage, and nobody can find it. Here every owner gets an eager `root` container (`ArtifactKind.root`, provisioned by the `ownerRootArtifact` DB hook on owner create/revive and cached per owner via `fetchThroughCache`), every item created in Drive starts with a placement, and removing an owned item from its last non-root container (or deleting that container) automatically reparents it back to the owner's root (`readAccess: 'private', operateAccess: 'private'`) via the `artifactTree:placement` DB hook (`reparentOrphanedArtifacts`). Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`AuditLog` retains full `before`/`after` history; reviving an artifact places it fresh at root via `REGENERATE_ON_REVIVE` without resurrecting old folder placements). Moving a placement never changes who owns it or crosses owners. Changing ownership is a separate, deliberate act (the `transferArtifact` Inquiry), so reorganising a folder can't silently hand bytes to someone else.

**Keeping a copy.** During an ownership transfer, if the sender asks to keep tracking the artifact and the recipient refuses tracking, the sender gets a copy with version history. See [the transfer test](../../apps/api/src/modules/artifact/tests/artifactActions.test.ts).

**Later loss of access (Copy-on-Revoke).** When a binding owner loses access to a bound `Artifact` (grant revoked/expired, `fromVersion` raised past active versions, placement removed or visibility narrowed, `CustomerRelationship` ended, cross-owner source soft-delete, ownership transfer, or org/space seat removal, role demotion, or entitlement revocation), the plan-then-batch reconciler (`apps/api/src/modules/resourceBinding/services/{captureBindingSnapshot,planBindingReconciliation,applyBindingReconciliation,reconcileExpiredArtifactBindings}.ts`) evaluates `artifactMinimumReadableVersion` before and after via `permissionsOfDelegateOwner` and either **preserves** a frozen snapshot in the binding owner's root (reusing immutable storage keys with `FileVersion.confirmedAt <= cutoffAt`, deduplicating copies per `(owner, source, fromVersion, cutoffAt)`, and shifting `ResourceBinding.sourceArtifactId` in place so `binding.id` and `/v1/resourceBinding/:id/download` URLs stay intact) or soft-deletes the binding when `preserveOnRevoke` resolves to `none` (via binding override or owner `Setting` `artifacts.preserveOnRevoke`, defaulting to `preserve`). Same-owner delete stamps `ResourceBinding.sourceDeletedAt` (healing on restore) instead of cloning back into the same owner's root.

| Problem | Use | Read | Signs you're bypassing it |
|---|---|---|---|
| A thing users own and share: "a file", "a folder", "a document", "something inside a workspace" | **`Artifact`** · model `packages/db/prisma/schema/artifact.prisma` — one row per thing, `kind` from `ArtifactKind` enum (`root`, `file`, `folder`) | § Kinds; `tickets/archived/FEAT-009-file-management.md` | a new folder or document table with its own owner columns and its own permission table |
| What a kind may contain: "can a folder hold a folder" | **`canContain`** · `packages/shared/src/artifact/artifactKinds.ts` — `isContainerKind`, `isRootKind`, `canContain`, `creatableArtifactKinds`, `containerArtifactKinds`, `ARTIFACT_MAX_DEPTH`, `ARTIFACT_MAX_CHILDREN` | § Kinds | `if (artifact.kind === 'folder')` checks spread through services |
| Put something in a folder or at an owner's root, change placement access, move placement, copy artifact | **`ArtifactPlacement`** · model — written only through **`createArtifactPlacement`**, **`updateArtifactPlacement`**, **`moveArtifactPlacement`**, **`copyArtifact`**, **`createArtifact`**, **`deleteArtifactPlacement`** · services `apps/api/src/modules/artifact/services/` | § Placements | a `parentId` or materialized `path` column; `db.artifactPlacement.create` from a controller |
| Share with a person, an org, a space, a member, or both parties to a customer relationship; time-limited share; leave a share | **`ArtifactPermission`** · model — materialized onto inheriting descendants via **`ArtifactEffectivePermission`**; grantees read shares via `GET /{owner}/artifactPermissions` and leave via `DELETE /artifactPermission/:id` | § Access | a per-feature share table; a shared-with JSON column |
| Can this caller read / edit / manage / delete this artifact | the route's declared **`permission`** + **`validateRecordPermission`** (`db:Artifact` and `db:ArtifactPlacement` in `packages/permissions/src/rebac/artifactResourcePermission.ts`, backed by materialized `Artifact.effectiveReadAccess`, `Artifact.effectiveOperateAccess`, and `ArtifactEffectivePermission`) | § Access | a custom permission walk outside `schemaMap`; skipping `db:ArtifactPlacement.read` when listing folder contents |
| Give an artifact to another user, org or space | **`transferArtifact`** · Inquiry service `apps/api/src/modules/inquiry/services/transferArtifact/` | § Ownership | rewriting `organizationId` on the row; copying the file and deleting the original |
| Read an artifact with its 1-step neighborhood (placements as artifact/container, permissions, effective permissions, bindings) | **`GET /artifact/:id`** (`artifactRead`, backed by `includeArtifactDetail` and `readArtifactDetail`, keeping Prisma relation names straight through) | § Navigating | joining placements, grants, and bindings by hand without the caller's view |
| Attach an artifact (or HTTPS URL) to a `User`, `Organization`, `Space`, `OrganizationUser`, or `SpaceUser` (`avatar`, `logo`, `banner`, or targetless `targetModel: null, bindingType: null` for tracking/retention) | **`ResourceBinding`** · registry `packages/shared/src/resourceBinding/` + routes `POST /{me,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings`, `GET /{me,user/:id,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings`, `GET/PATCH/DELETE /resourceBinding/:id` | § Bindings; `tickets/FEAT-030-resource-bindings-and-lazy-copy.md` | adding URL columns to models; creating a binding around `createResourceBinding`, which skips the artifact checks |
| Delete a folder, or delete a folder and its exclusive contents | **`DELETE /artifact/:id`** (`artifactDelete`), `artifactPlacementsAsContainer[].artifact.exclusive` on **`GET /artifact/:id`**, **`/v1/batch`** | § Deleting | a delete that walks a container's members and removes them; a bespoke delete-many endpoint |

---

## Kinds

```ts
// packages/shared/src/artifact/artifactKinds.ts (mirrors enum ArtifactKind in artifact.prisma)
containerChildren = { folder: ['file', 'folder'] };
creatableArtifactKinds = ['folder', 'file'];
```

`ArtifactKind.root` is the per-owner root container provisioned eagerly by `ownerRootArtifact` on owner create/upsert/revive, enforced unique per owner via partial unique indexes (`WHERE "kind" = 'root' AND "deletedAt" IS NULL`). A root container can hold any non-root kind, can never be placed inside another container, and cannot be deleted, renamed, moved, copied, or granted direct `ArtifactPermission`s via API (`422`). Owner soft-delete cascades still soft-delete the root container cleanly.

A fork adds each kind below the template marker in `enum ArtifactKind` (`packages/db/prisma/schema/artifact.prisma`). Declare allowed children for a new container in `containerChildren` in `packages/shared/src/artifact/artifactKinds.ts`. `kind` is immutable after creation (`immutableFields`). The owner create routes (`{me,organization,space,organizationUser,spaceUser}CreateArtifact`) create `creatableArtifactKinds` (`folder`, `file`). File bytes are uploaded and versioned through `POST /v1/artifact/{id}/fileVersions` → S3 presigned POST (`uploads/{fileVersionId}`) → `POST /v1/fileVersion/{id}/confirm` (copy-then-verify into an immutable `objects/{uuid}` key, serialized per version ID), reverted via `POST /v1/fileVersion/{id}/revert`, listed inline on `GET /v1/artifact/{id}` (`fileVersions`, active-only, newest-first, filtered by `fromVersion` — non-active rows stay hidden so `fileVersions[0]` is always the current downloadable version and abandoned uploads do not clutter history until FEAT-030's sweeper lands), and downloaded via `GET /v1/artifact/{id}/download` (latest active) or `GET /v1/fileVersion/{id}/download` (specific version) via short-lived presigned GETs for both authenticated and anonymous `public` callers. `FileVersion.version` auto-increments per artifact in the `fileVersionNumber` before-create DB hook, and each `FileVersion` carries an optional `description` note accepted on init and revert and preserved on copy.

**No versions on artifacts.** An artifact's history is its audit log (`Artifact`, `ArtifactPlacement`, `ArtifactPermission`, and `FileVersion` are audit-enabled). Only a kind whose content is versioned keeps snapshots on its own table: today that is `file` → `FileVersion` (1-hop child of `Artifact`).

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
| **copy artifact** (`POST /artifact/:id/copy`) | a new artifact in `targetContainerArtifactId` or an owner root (`ownerModel` + owner keys, or omit both for the caller's personal root), with optional `name` and `includeHistory` (default `false`); by default a file copy creates a fresh `v1` from the latest active version (`>= artifactMinimumReadableVersion`), or with `includeHistory: true` preserves all readable active versions sharing the source's immutable object keys; a container is copied without its contents | `read` on the source, `operate` on the target container |
| **remove placement** (`DELETE /artifactPlacement/:id`) | hard-deletes a placement (refuses removing an artifact's sole same-owner root placement with `422` — use `DELETE /artifact/:id` to delete the artifact; removing the last non-root placement reparents the owned artifact back to its owner's root as `private`) | same-owner: `manage` on artifact, `operate` on container; cross-owner: `operate` on container (even if read access was later revoked) |

A placement is refused when the container's kind does not allow the child's kind (`canContain`), it would close a loop, it would nest deeper than `ARTIFACT_MAX_DEPTH` (50 non-root levels, longest path via `ArtifactAncestor`), or the container already holds `ARTIFACT_MAX_CHILDREN` (500) direct items.

**Locking & auditing.** Placement, access, permission, transfer, and delete writes hold `withArtifactOwnersLock` (`withOwnerLock(owner, 'containers')`, locked in deterministic order when multiple owners are involved) before locking rows with `db.findForUpdate`. Placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`) and audit-enabled (`ParentEdgeRegistry.ArtifactPlacement` points to `containerArtifactId` so cross-owner placements audit under the container owner's tenant).

---

## Access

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

## Ownership

Ownership never changes as a side effect. **`transferArtifact`** is an Inquiry from the current owner (a user, organization or space) to the receiver; whoever manages the owner it is leaving may send it.
- The receiver accepts or declines. On accept, under `withArtifactOwnersLock`, the artifact's owner changes, the artifact is placed in the receiver's `root` container with `readAccess: 'private', operateAccess: 'private'`, all old placements are hard-deleted, and all old grants are soft-deleted, so the receiver starts clean. Every step is in the audit log.
- If the sender asked to keep tracking it (`keepTracking`), the sender keeps a pointer: a targetless `ResourceBinding` (`targetModel: null, bindingType: null`) owned by the sender plus a `viewer` grant. If the receiver refuses the pointer (`allowTracking: false`), the sender keeps a copy instead. Copies happen only then.
- Auto-approve is off for now (the receiver explicitly approves or declines).
- Only non-container artifacts transfer for now, one artifact per Inquiry.
- **Planned follow-ups:** transfer access modes (e.g., wipe all access vs preserve existing grants), supporting member workspaces (`OrganizationUser` / `SpaceUser`) as transfer sources and targets (e.g., a member/contractor turning in work to their org or space), and bulk send/accept UX in the UI (`tickets/FEAT-032-file-browser-ui.md`).

---

## Deleting

- **Deleting an artifact needs `delete`** (`own` on the artifact, or org/space `owner` break-glass on `OrganizationUser`/`SpaceUser` artifacts), and removes all its placements (`softDeleteCascade`). Root containers cannot be deleted via API (`422`).
- **Deleting a container deletes the container, never its contents.** Exclusive same-owner children are automatically reparented to the owner's `root` (`readAccess: 'private', operateAccess: 'private'`) by the `artifactTree:placement` hook (`reparentOrphanedArtifacts`).
- **Deleting the contents as well is a separate action.** `GET /artifact/:id` returns `artifactPlacementsAsContainer`, where each nested `artifact` carries an `exclusive` boolean (items that sit in this container and no other same-owner container). To delete them, send their `DELETE /api/v1/artifact/:id` requests through `POST /api/v1/batch/execute` with `strategy: 'transactionAll'` (one transaction, all or nothing), contents in the first round and the container in a later round: a caller whose access to the contents comes through the container loses it once the container is gone.
- Deleted artifacts' bytes are reclaimed by the single `FileVersion.status` sweeper (`apps/api/src/modules/fileVersion/services/sweepFileVersions.ts`, scheduled every 15m via `sweepFileVersions` cron job): stale `pending` uploads transition `pending → failed` (`expire`) and delete their `uploads/{id}` staging objects under `withFileVersionConfirmLock`; interrupted `purging` keys finish `deleteObject → purged` (`finishPurge`); and tombstoned `active` keys past retention (`FILE_PURGE_RETENTION_DAYS = 30`) transition `active → purging` (`purge`, locking referencing artifacts inside `db.txn`) → `deleteObject` → `purged` (`finishPurge`) only when every `FileVersion` sharing the immutable key is past retention and zero live `ResourceBinding`s point at any artifact holding that key. All three sweeper edges live in `fileVersionTransitions.ts` with `permission: null` (legality-only via `assertSystemTransition`).

---

## Navigating

Artifacts are a flat table of nodes; navigating a workspace tree is reading placements:

| View | Route |
|---|---|
| Owner's flat artifact list (paginated + `filterLens` + SQL access reflection on `effectiveReadAccess`/`effectiveOperateAccess`; excludes `root` containers; pass `search` / `searchFields` to filter; includes `artifactPermissions` for managers) | `GET /me/artifacts`, `/user/:id/artifacts`, `/organization/:id/artifacts`, `/space/:id/artifacts`, `/organizationUser/:id/artifacts`, `/spaceUser/:id/artifacts` |
| Owner's workspace root / placements (paginated; defaults to root placements — both owned items and external pins/reshares — with `placement.id`, `placement.readAccess`, `placement.operateAccess`, `artifact`, and `containerArtifact` inline; public-callable for public/tenant root reshares) | `GET /me/artifactPlacements`, `/user/:id/artifactPlacements`, `/organization/:id/artifactPlacements`, `/space/:id/artifactPlacements`, `/organizationUser/:id/artifactPlacements`, `/spaceUser/:id/artifactPlacements` |
| Shared with owner ("Shared with me": paginated active `ArtifactPermission` rows with each `artifact` inline, including `CustomerRelationship` shares) | `GET /me/artifactPermissions`, `/organization/:id/artifactPermissions`, `/space/:id/artifactPermissions`, `/organizationUser/:id/artifactPermissions`, `/spaceUser/:id/artifactPermissions` |
| Single artifact + 1-step neighborhood (scalar `effectiveReadAccess`, `effectiveOperateAccess`, `effectiveRole`, and exact Prisma relation names: `artifactPlacementsAsArtifact` with `containerArtifact` + `artifactPermissions` for managers, `artifactPlacementsAsContainer` with `artifact` + `exclusive` + `artifactPermissions` for managers, visible `resourceBindings`, active `fileVersions` filtered by `fromVersion`, and for managers `artifactPermissions` + `artifactEffectivePermissions`) | `GET /artifact/:id` |

`GET /artifact/:id` loads its 1-step relations (`includeArtifactDetail`) and filters them per-caller in `readArtifactDetail` using `hydrateMany('artifactPlacement', ...)` and `hydrateMany('resourceBinding', ...)` (enforcing `db:ArtifactPlacement.read` and `db:ResourceBinding.read` via real `check()`) without renaming Prisma relations.

---

## Bindings

`ResourceBinding` records how an owner (`User`, `OrganizationUser`, `Organization`, `Space`, or `SpaceUser`) consumes, renders, or retains an `Artifact` (or external `https://` `url`) — either attached to a target slot (`avatar`, `logo`, `banner`) or targetless (`targetModel: null`, `bindingType: null`) for tracking/retention.

- **Invariants:** each `ResourceBinding` has three immutable connector axes — required 5-way `owner` (`User`, `OrganizationUser`, `Organization`, `Space`, `SpaceUser`), immutable `source` (`Artifact` or `https://` `url`), and nullable immutable `target` (`targetModel` + `target*Id`, `null` for a targetless binding). One registry, `RESOURCE_BINDING_TYPES` (`packages/shared/src/resourceBinding/registry.ts`), lists each target model and the binding types it supports (`isUnique`, `allowUrl`, `defaultReadAccess`, and artifact `kinds`/`contentTypePrefix`), extensible below the template marker. Everything else reads it:
  - **Row rules** (`apps/api/src/hooks/rules/resourceBindingRules.ts`, through `RulesRegistry`, on every write): the target model supports the `bindingType` and source, `isUnique` is the registry's value, targetless bindings stay `readAccess: private`, `url` is set exactly when `sourceModel` is `url`, and the target is the owner, or a space of the owner organization.
  - **`isUnique`:** partial unique indexes allow one not-deleted binding per target and `bindingType` while it is `true`; otherwise nothing collides. The key is the target, whoever owns the binding, and a taken one answers `409`: delete the old binding to bind a new one.
  - **Permissions** (`db:ResourceBinding`, `packages/permissions/src/rebac/resourceBindingResourcePermission.ts`): `create` is asked on the hydrated pseudo-record (`submodelPermission: 'create'`), so one schema rule covers the caller's permission on the owner, `read` on the source artifact, and permission on the target (when targeted). An organization can therefore bind to its own space when the actor manages that space, or is the organization itself (its token at the owner role). Changing or deleting a binding takes permission on both the owner and the target, so an organization lock cannot be changed or removed by space owners or by an organization admin with no role on the space; an organization owner can delete what a space or member bound. `GET /space/:id/resourceBindings` lists these too, and `transferSpace` deletes them when the space leaves the organization.
  - **Artifact shape checks** (`validateResourceBindingArtifact`, on create only, since a row rule sees only the binding): not a root container, and the `kind` and latest active `FileVersion` `contentType` the type asks for — never `effectiveReadAccess` (access is controlled by `ResourceBinding.readAccess`, so a private shared artifact can be bound directly as a public logo). Why create only: an artifact that later changes or is deleted must not stop its binding's owner from being restored.
  - **Reads, MIME drift & consumption (`readAccess` + `GET /v1/resourceBinding/:id/download`):** `ResourceBinding.readAccess` is `public | private` (mutable on `PATCH`, defaulting to the binding type's `defaultReadAccess` or `private` when targetless). `db:ResourceBinding.read` admits `manage`, `readAccess === 'public'` (anonymous included), `read` on the target when targeted, or owner read / member-seat `own` break-glass when targetless. `GET /v1/resourceBinding/:id/download` gates on `db:ResourceBinding.read` and presigns the latest active `FileVersion` matching the binding type's `contentTypePrefix` (so post-bind MIME drift keeps serving the last compatible version and heals automatically) without granting `db:Artifact.read`.
  - **Owner-read backing & copy-on-revoke:** `createResourceBinding` ensures the binding's owner can read the source artifact (auto-granting `viewer` at the caller's `fromVersion` floor if the caller holds `manage`, or returning `403` for a non-manager). Live revocations reconcile synchronously via `resourceBindingReconcile` (registered before `softDeleteCascade`), `artifactTree:placement`, and `transferArtifact`; expired grants reconcile in `confirmFileVersion` / `revertFileVersion` (before promoting a new active version) plus the `reconcileExpiredArtifactBindings` cron job using `FileVersion.confirmedAt`. `sourceArtifactId` is loosened in `IMMUTABLE_FIELDS` for in-place shifts while excluded from `PATCH` schemas.

  Targetless bindings (`targetModel: null`, `bindingType: null`) accept any non-root artifact or HTTPS URL and stay `readAccess: private`. Only consumption/retention attributes (`order`, `mediaSettings`, `conditions`, `preserveOnRevoke` — `inherit | preserve | none`, `readAccess` — `public | private`) are mutable on `PATCH`.
- **Lifecycle:** `ResourceBinding` is audit-enabled (`AuditSubjectModel.ResourceBinding`, carrying direct `userId`/`organizationId`/`spaceId` tenant columns), ordered via `orderedListRegistry`, and soft-deleted whenever either its owner or target is deleted (`softDeleteCascade`, with `sourceArtifact` in `CASCADE_EXEMPT`). `transferArtifact` with `keepTracking` writes a targetless `ResourceBinding` + `viewer` grant.

No frontend is built yet (`tickets/FEAT-032-file-browser-ui.md`).

---

## Source map

| Concern | Path |
|---|---|
| Schema | `packages/db/prisma/schema/{artifact,artifactAncestor,artifactEffectivePermission,artifactPlacement,artifactPermission,fileVersion,resourceBinding}.prisma` |
| Kind catalog, file constants & binding registry | `packages/shared/src/artifact/{artifactKinds,fileConstants}.ts`, `packages/shared/src/resourceBinding/registry.ts` |
| ReBAC rules, transitions & access helpers | `packages/permissions/src/rebac/{artifactResourcePermission,resourceBindingResourcePermission,artifactAccess,admittedRecords,admittedActors}.ts`, `packages/permissions/src/transitions/fileVersionTransitions.ts` |
| Validations | `apps/api/src/modules/artifact/validations/{validateArtifactPermissionGrant,validateFileArtifact,validateNotRootArtifact,validateContainable,validatePlacementAccess,validateNoContainerCycle,validatePlacementPermissions}.ts`, `apps/api/src/modules/resourceBinding/validations/validateResourceBindingArtifact.ts` |
| Materialized tree, version numbering & root hooks, binding rules | `apps/api/src/hooks/ownerRootArtifact/hook.ts`, `apps/api/src/hooks/fileVersionNumber/hook.ts`, `apps/api/src/hooks/rules/resourceBindingRules.ts`, `apps/api/src/hooks/artifactTree/{hook,fetchArtifactTreeAround,syncAncestors,syncJoinRows,reparentOrphanedArtifacts,syncArtifactAncestors,syncPermissionDescendants}.ts` |
| Placements, creation, file versions & sweeper | `apps/api/src/modules/artifact/services/{createArtifact,createArtifactPlacement,updateArtifactPlacement,moveArtifactPlacement,copyArtifact,deleteArtifactPlacement,artifactPlacementUtils,artifactOwner}.ts`, `apps/api/src/modules/fileVersion/services/{fileVersionUtils,createFileVersion,confirmFileVersion,revertFileVersion,downloadFile,sweepFileVersions}.ts`, `apps/api/src/jobs/handlers/sweepFileVersions.ts` |
| Navigation & shared | `apps/api/src/lib/prisma/admittedRecordsWhere.ts`, `apps/api/src/modules/artifact/queries/{artifactIncludes,ownerArtifactsQuery}.ts`, `apps/api/src/modules/artifact/services/readArtifactDetail.ts`, `apps/api/src/modules/artifactPermission/queries/ownerArtifactPermissionsQuery.ts`, `apps/api/src/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery.ts` |
| Ownership | `apps/api/src/modules/inquiry/services/transferArtifact/` |
| Deleting | `apps/api/src/modules/artifact/controllers/artifactDelete.ts` |
| Routes | `apps/api/src/modules/{artifact,artifactPlacement,artifactPermission,fileVersion,resourceBinding}/`, `{me,organization,space,organizationUser,spaceUser}CreateArtifact`, `{me,user,organization,space,organizationUser,spaceUser}ReadManyArtifacts`, `{me,user,organization,space,organizationUser,spaceUser}ReadManyArtifactPlacements`, `{me,organization,space,organizationUser,spaceUser}ReadManyArtifactPermissions`, `{me,organization,space,organizationUser,spaceUser}CreateResourceBinding`, `{me,user,organization,space,organizationUser,spaceUser}ReadManyResourceBindings` |
