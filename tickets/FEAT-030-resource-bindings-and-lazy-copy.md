# FEAT-030: ResourceBindings, Lazy Copy (Copy-on-Revoke) & Orphan Sweeper

> **Status:** In Progress (split into 3 passes; transfer/submit-adopt moved to a separate transfer PR)
> **Depends on:** `tickets/FEAT-009-file-management.md`, `tickets/FEAT-029-file-storage-and-versioning.md`

## Scope (3 passes)

- **Pass 1 — `ResourceBinding` layer & URL cleanup (in progress):**
  - Lightweight string `bindingType` registry (`packages/shared/src/resourceBinding/`: `avatar`, `logo`, `banner`, `tracking`, extensible below template marker) enforcing `cardinality` (`single` | `many`), allowed `resources` (`User` | `Organization` | `Space`; `CustomerRelationship` deferred), `accepts` (`kinds`, `mimePrefixes`, `allowUrl`), `requiresPublic`, and `systemManaged`.
  - Routes: `GET/POST /v1/{me,organization/:id,space/:id}/resourceBindings` (`single` replaces in place under `db.findForUpdate(..., { upserting: true })`) and `GET/PATCH/DELETE /v1/resourceBinding/:id`.
  - Anchored bind rule (owned by resource OR direct unexpired `ArtifactPermission` for that resource), `db:ResourceBinding` ReBAC rules (public read for `requiresPublic` types), `orderedListRegistry` (`order`), `ParentEdgeRegistry` (`resourceModel`), `AUDIT_ENABLED_MODELS`, and drop `Space.logoUrl` (keeping Better Auth's `User.image`).
- **Pass 2 — Consumer-owned `preserveOnRevoke` & Copy-on-Revoke reconciler:**
  - `ArtifactPermission.preserveOnRevoke` (`Boolean?`: `true` | `false` | `null` inheriting from grantee's `Setting` `artifacts.preserveOnRevoke`, defaulting to `true`) writable by the **grantee** (consumer), never the issuer.
  - `FileVersion.confirmedAt DateTime?` + `ArtifactPermission.preservedAt DateTime?` and one reconciler job over ended grants (`DELETE`, `expiresAt`, artifact/owner delete cascades, `transferArtifact`), supporting both files and folders (cloning shared folder subtrees into the grantee's root).
  - Post-bind drift handling for active bindings: source artifact access narrowing (`public → private`), newer non-matching `FileVersion` content types, source artifact soft-delete, and `transferArtifact` grant wipes (deciding whether public reads require the source to still qualify or whether the reconciler forks/detaches).
- **Pass 3 — Single `FileVersion.status` sweeper:**
  - Legality-only job transitions (`expire`, `purge`, `finishPurge` with `permission: null`) in `fileVersionTransitions.ts`, stale `pending → failed` + `uploads/{id}` cleanup, and per-key S3 purge (`purging → deleteObject → purged`) respecting unpreserved ended grants.

## Deferred to separate PRs

- `transferSpace` cross-org grant/placement policy & cross-scope submit/adopt workflow (separate transfer PR).
- `CustomerRelationship` bindings & per-relationship preservation setting overrides.
