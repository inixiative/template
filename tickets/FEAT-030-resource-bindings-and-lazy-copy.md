# FEAT-030: ResourceBindings, Lazy Copy (Copy-on-Revoke) & Orphan Sweeper

> **Status:** In Progress (split from `tickets/archived/FEAT-009-file-management.md` into 3 passes; transfer/submit-adopt moved to a separate transfer PR)
> **Depends on:** `tickets/archived/FEAT-009-file-management.md`, `tickets/archived/FEAT-029-file-storage-and-versioning.md`

## Scope (3 passes)

- **Pass 1 — `ResourceBinding` layer & URL cleanup (in progress):**
  - 3-axis `ResourceBinding` model: required 5-way `owner` (`User` | `OrganizationUser` | `Organization` | `Space` | `SpaceUser`), immutable `source` (`Artifact` | `https://` `url`), and nullable immutable `target` (`targetModel?`, `target*Id?`, `bindingType?`, with `null` representing a targetless tracking/retention binding).
  - Mutable consumption & retention attributes on `PATCH` only: `order`, `mediaSettings`, `conditions`, and `preserveOnRevoke` (`PreserveOnRevoke`: `inherit` | `preserve` | `none`, defaulting to `inherit`; `ArtifactPermission.preserveOnRevoke` dropped).
  - One registry of target models and the binding types each supports (`packages/shared/src/resourceBinding/`, extensible below the template marker), piped into the normal row rules; `isUnique` on the row plus partial unique indexes keep one binding per target; a taken slot answers `409`; an organization may bind to its own space; `createResourceBinding` checks the artifact's kind, read access and `contentType`.
  - Routes (`API-005` compliant): `POST /v1/{me,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings`, `GET /v1/{me,user/:id,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings` (via `fetchSubmodelAdmittedRecordsWhere`), and `GET/PATCH/DELETE /v1/resourceBinding/:id`.
  - `db:ResourceBinding.create` on the hydrated pseudo-record (permission on the owner, `read` on the source, permission on the target), `falsePolymorphism` nullable-axis support, `AUDIT_ENABLED_MODELS`, `orderedListRegistry`, dual-edge `softDeleteCascade`, `transferArtifact` targetless tracking, and drop `Space.logoUrl` (keeping Better Auth's `User.image`).
- **Pass 2 — Copy-on-Revoke reconciler & drift handling:**
  - Owner `Setting` `artifacts.preserveOnRevoke` (`preserve` | `none`, defaulting to `preserve`) resolved when `ResourceBinding.preserveOnRevoke === 'inherit'`.
  - `FileVersion.confirmedAt DateTime?` and one reconciler over lost binding-owner access (grant revoke/expiry, `fromVersion` advance, folder removal, public → private narrowing, source soft-delete, transfer), cloning accessible file/folder snapshots into the binding owner's root and atomically soft-deleting + recreating the binding pointing at the preserved copy (or soft-deleting when `none`), plus capturing descendant/version evidence before `syncPermissionDescendants` clears it.
  - A binding's owner need not be able to read its artifact (Pass 1 checks only the caller), so copy only for an owner who had access and lost it, never for one who never had it.
  - Post-bind drift handling for active bindings (visibility narrowing, incompatible new `FileVersion` MIME types, public slot vs. private frozen copy policy).
- **Pass 3 — Single `FileVersion.status` sweeper:**
  - Legality-only job transitions (`expire`, `purge`, `finishPurge` with `permission: null`) in `fileVersionTransitions.ts`, stale `pending → failed` + `uploads/{id}` cleanup, and per-key S3 purge (`purging → deleteObject → purged`) respecting unreconciled bindings.

## Deferred to separate PRs

- `transferSpace` cross-organization grant/placement policy & cross-scope submit/adopt workflow (separate transfer PR).
- `CustomerRelationship` bindings & per-relationship retention setting overrides.
