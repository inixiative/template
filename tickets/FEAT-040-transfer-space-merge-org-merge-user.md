# FEAT-040: `transferSpace`, `mergeOrganization`, and `mergeUser`

**Status:** 🆕 Not Started · **Line:** FEAT · **Priority:** Low · **Related:** `FEAT-016` (inquiry lineage), `FEAT-030` (`ResourceBinding` & copy-on-revoke), `FEAT-033` (`transferProject`), PR [#348](https://github.com/inixiative/template/pull/348) (`feat/merge-user-inquiry`)

> **`transferSpace` is currently disabled** (`disabled: true` on `transferSpaceService`, nav links hidden) until cross-tenant reparenting and entity consolidation are designed and built together cleanly. The underlying `transferSpace` service and its existing unit tests remain in place so the composite-key and member-tombstone invariants do not rot.

## Why one ticket

Moving a `Space` to another `Organization` (`transferSpace`), merging one `Organization` into another (`mergeOrganization`), and merging one `User` into another (`mergeUser`) are three slices of the same hard problem: **reparenting or consolidating a tenant/identity across every composite FK, membership, artifact tree, binding, entitlement, integration, audit log, and cache without leaving cross-tenant leaks or orphaned state.**

Solving `transferSpace` in isolation misses the shared machinery that `mergeOrganization` and `mergeUser` also require (schema-driven repoint registries, collision-before-write resolution, root-artifact merging, copy-on-revoke handoffs, and safe hard/soft delete scopes).

## Prior art to build on

- **`transferSpace` baseline** (`apps/api/src/modules/space/services/transferSpace.ts`): already handles `Space.organizationId` update (`ON UPDATE CASCADE` on composite keys), `Space.slug` uniqueness, tombstoning cross-space `ProjectIntegration`s, tombstoning org-owned `ResourceBinding`s on the space, tombstoning dropped `SpaceUser`s with a key-held tombstoned `OrganizationUser` + `memberSelfGrant` in the target org, and `clearSpaceRowCaches`.
- **`mergeUser` draft** (open PR [#348](https://github.com/inixiative/template/pull/348), commits `510a411da` / `0371706b8`, plus its draft `mergeOrganization` notes): schema-driven `userKeyColumns` repoint queue, `fetchRowAlreadyHoldingTheUniqueKey` (detecting collisions before write rather than catching unique errors), `db.withUserMerge` scoped escape hatch for `preventHardDelete` / `immutableFields`, `orphanAuditColumnsOfSourceUser`, and `closeRowsWhoseEndsBecameOneRecord`.

## Scope

### 1. Shared reparenting & consolidation machinery
- Schema-driven key-column registries (`userKeyColumns`, `organizationKeyColumns`, `spaceKeyColumns`) so every new FK or polymorphic party column is covered automatically (with a CI/unit test enforcing coverage against `prismaMap`).
- Pre-write collision detection (`fetchRowAlreadyHoldingTheUniqueKey`) and deterministic conflict resolution rules (target wins vs. rename/suffix vs. refuse).
- Cache invalidation across all re-keyed rows (since `ON UPDATE CASCADE` bypasses row-level cache hooks).
- Audit attribution & lineage: preserve historical rows about the retiring source entity while repointing downstream subjects cleanly.
- Close or prune self-referencing edges (`CustomerRelationship`, `Inquiry`, etc.) whose two parties collapse into the same entity.

### 2. `transferSpace` (Space: `orgA` → `orgB`)
- **Artifacts, placements & permissions (deferred from `FEAT-030`):**
  - Cross-org `ArtifactPermission` and `ArtifactPlacement` policy: what happens to `orgA` grants on `Space` artifacts, `Space` grants on `orgA` artifacts, cross-owner placements/bookmarks between `orgA` and `Space`, and `ArtifactEffectivePermission` / `ArtifactAncestor` resync.
  - `ResourceBinding` & copy-on-revoke interaction (`FEAT-030` Pass 2): org-owned bindings on the space, space-owned bindings pointing at `orgA` private/tenant artifacts, and `orgA` bindings pointing at `Space` artifacts.
  - Cross-scope submit/adopt workflow (optional follow-up if needed alongside space transfers).
- **Members & inquiry lineage:**
  - Dropped `SpaceUser`s vs. kept `SpaceUser`s, pending open inquiries involving the space or its dropped members, and optional `inviteOrganizationUser` child inquiry spawning (`FEAT-016`).
- **Tenant-scoped links & resources:**
  - `ProjectIntegration` / `Integration` / `Token` / `Entitlement` / `RuleReference` / `Segment` / `Setting` / `EmailTemplate` / `EmailComponent` / `WebhookSubscription` audit across the org boundary.
- Re-enable `transferSpaceService` (`disabled: false`) and restore the `Transfer` / `Incoming Transfers` nav entries once verified end-to-end.

### 3. `mergeOrganization` (Organization: `orgA` → `orgB`)
- **Inquiry flow:** source `Organization` (`own`) sends; target `Organization` (`own`) approves with an explicit confirmation payload (`{ sourceOrganization: { id, name } }`) and pre-approval impact summary.
- **Members:** merge `OrganizationUser` rows (decide role conflict rule when a user is in both orgs); move non-colliding members via `ON UPDATE CASCADE`.
- **Spaces:** delegate every source `Space` through `transferSpace` (with slug collision handling) so single-space transfer and org merge share one code path.
- **Artifacts & bindings:** merge two `ArtifactKind.root` containers (e.g. move `orgA`'s root contents into a folder or target root + resync ancestors/effective permissions), resolve unique `ResourceBinding` slots (`logo`, `banner` — target wins), and reconcile `ArtifactPermission`s.
- **Unique resources:** target wins on one-per-owner `Integration`s (soft-deleting source and degrading its grants/Signets), `Setting` keys, `Tag`s, `EmailTemplate`/`EmailComponent` slugs, and `Project` names (decide drop vs. rename).
- **Relationships & billing:** close any `CustomerRelationship` between `orgA` and `orgB`; decide whether active subscriptions/billing/capacity pools block merge or migrate (Kingdom).
- Tombstone or hard-delete `orgA` inside a scoped merge transaction.

### 4. `mergeUser` (User: `userA` → `userB`)
- Fold in and update PR [#348](https://github.com/inixiative/template/pull/348) (`feat/merge-user-inquiry`) onto current `main` (covering `Artifact`, `ResourceBinding`, `FileVersion`, and recent ReBAC/party changes added since PR #348).
- **Auth identities:** merge Better Auth `Account`, `Passkey`, `TwoFactor`, `Session`, and `Contact` / login email records without violating email uniqueness.
- **Memberships:** merge colliding `OrganizationUser` / `SpaceUser` memberships when both users belong to the same org or space (composite keys `(organizationId, userId)` and `(organizationId, spaceId, userId)`), including member-owned resources.
- **Artifacts & bindings:** merge two `User` (and colliding `OrganizationUser`/`SpaceUser`) `ArtifactKind.root` containers, resolve unique `avatar` `ResourceBinding` collisions (target wins), and reconcile `ArtifactPermission` grants/grantee rows.
- **Cleanup:** orphan source audit actor references cleanly, close collapsed self-edges, and remove/redact `userA`.

## Open questions before building

1. **Member role conflicts (`mergeOrganization` / `mergeUser`):** does target always win, or does the higher role win?
2. **Per-owner name/slug collisions (`Project`, `Space`, `EmailTemplate`, `Segment`, folders):** rename with a suffix, require explicit mapping in the approval payload, or let target win and soft-delete source?
3. **Artifact root merge (`mergeOrganization` / `mergeUser`):** place source's root items directly into target's root, or nest them under a `"Merged from <name>"` folder?
4. **Active billing / subscriptions / hosted infrastructure (Kingdom):** refuse merge/transfer while active subscriptions or managed hosts exist, or migrate them?
