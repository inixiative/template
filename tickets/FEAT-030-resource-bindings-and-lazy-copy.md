# FEAT-030: ResourceBindings, Lazy Copy (Copy-on-Revoke) & Orphan Sweeper

> **Status:** In Progress (split from `tickets/archived/FEAT-009-file-management.md` into 3 passes; transfer/submit-adopt moved to a separate transfer PR)
> **Depends on:** `tickets/archived/FEAT-009-file-management.md`, `tickets/archived/FEAT-029-file-storage-and-versioning.md`

## Scope (3 passes)

- **Pass 1 — `ResourceBinding` layer & URL cleanup (merged in #378):**
  - 3-axis `ResourceBinding` model: required 5-way `owner` (`User` | `OrganizationUser` | `Organization` | `Space` | `SpaceUser`), immutable `source` (`Artifact` | `https://` `url`), and nullable immutable `target` (`targetModel?`, `target*Id?`, `bindingType?`, with `null` representing a targetless tracking/retention binding).
  - Mutable consumption & retention attributes on `PATCH` only: `order`, `mediaSettings`, `conditions`, `preserveOnRevoke` (`PreserveOnRevoke`: `inherit` | `preserve` | `none`, defaulting to `inherit`; `ArtifactPermission.preserveOnRevoke` dropped), and `readAccess` (`ResourceBindingReadAccess`: `public` | `private`, defaulting to the binding type's `defaultReadAccess` or `private` when targetless).
  - One registry of target models and the binding types each supports (`packages/shared/src/resourceBinding/`, extensible below the template marker), piped into the normal row rules; `isUnique` on the row plus partial unique indexes keep one binding per target; a taken slot answers `409`; an organization may bind to its own space; `createResourceBinding` checks the artifact's kind and `contentType` (not `effectiveReadAccess`).
  - Routes (`API-005` compliant): `POST /v1/{me,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings`, `GET /v1/{me,user/:id,organization/:id,organizationUser/:id,space/:id,spaceUser/:id}/resourceBindings` (via `fetchSubmodelAdmittedRecordsWhere`), `GET/PATCH/DELETE /v1/resourceBinding/:id`, and `GET /v1/resourceBinding/:id/download` (gated on `db:ResourceBinding.read`, presigning the latest active `FileVersion` without granting `db:Artifact.read`).
  - `db:ResourceBinding.create` on the hydrated pseudo-record (permission on the owner, `read` on the source, permission on the target), `db:ResourceBinding.read` (`manage` | `readAccess: public` | target `read`, falling back to owner read / member-seat `own` when targetless), `falsePolymorphism` nullable-axis support, `AUDIT_ENABLED_MODELS`, `orderedListRegistry`, dual-edge `softDeleteCascade`, `transferArtifact` targetless tracking, and drop `Space.logoUrl` (keeping Better Auth's `User.image`).
- **Pass 2 — Copy-on-Revoke reconciler & drift handling (in progress):**
  - Owner `Setting` `artifacts.preserveOnRevoke` (`preserve` | `none`, defaulting to `preserve`) on all 5 artifact owners, resolved when `ResourceBinding.preserveOnRevoke === 'inherit'`.
  - `FileVersion.confirmedAt DateTime?` + plan-then-batch reconciler (`captureBindingSnapshot.ts`, `planBindingReconciliation.ts`, `applyBindingReconciliation.ts`, `reconcileExpiredArtifactBindings.ts`, `reconcileScope.ts`) using real ReBAC (`permissionsOfDelegateOwner` + `artifactMinimumReadableVersion` with optional clock `bridgeData`), capturing `before` state ahead of `softDeleteCascade` / `syncArtifactAncestors`, deduplicating copies per `(owner, source, fromVersion, cutoffAt)`, recursively freezing readable folder subtrees, and **shifting `ResourceBinding.sourceArtifactId` in place** (loosened in `IMMUTABLE_FIELDS`, excluded from `PATCH` schemas) so `binding.id` and `/download` URLs stay continuous.
  - Owner-read backing invariant on bind (`createResourceBinding` auto-grants `viewer` at caller's `fromVersion` floor if caller holds `manage`, else `403`); same-owner delete stamps `ResourceBinding.sourceDeletedAt` (clears on restore); post-bind MIME drift filtered in `downloadResourceBinding`; expired grants reconciled in `confirmFileVersion` / `revertFileVersion` (before activating new versions) plus the `reconcileExpiredArtifactBindings` cron job.
- **Pass 3 — Single `FileVersion.status` sweeper:**
  - Legality-only job transitions (`expire`, `purge`, `finishPurge` with `permission: null`) in `fileVersionTransitions.ts`, stale `pending → failed` + `uploads/{id}` cleanup, and per-key S3 purge (`purging → deleteObject → purged`) respecting unreconciled bindings.

## Deferred to separate PRs

- `transferSpace` cross-organization grant/placement policy & cross-scope submit/adopt workflow (tracked in `tickets/FEAT-040-transfer-space-merge-org-merge-user.md`; `transferSpace` is disabled until then).
- `CustomerRelationship` bindings & per-relationship retention setting overrides.
