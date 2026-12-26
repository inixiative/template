# FEAT-030: ResourceBindings, Lazy Copy (Copy-on-Revoke) & Orphan Sweeper

> **Status:** Open (split from `tickets/archived/FEAT-009-file-management.md`)
> **Depends on:** `tickets/archived/FEAT-009-file-management.md`, `tickets/archived/FEAT-029-file-storage-and-versioning.md`

## Scope

Build the usage layer (`ResourceBinding`), copy-on-revoke protection, and background sweeper on top of the schema columns landed in `FEAT-009` and `FEAT-029` (`ResourceBinding`, `ArtifactPermission.preserveOnRevoke`, `ArtifactPermission.fromVersion`):

- **ResourceBinding routes & invariants:** add the `ResourceBinding` type registry (`packages/shared/src/resourceBinding/`) and bind/unbind an artifact to a `User`, `Organization`, `Space`, or `CustomerRelationship` (`logo`, `avatar`, `banner`, `tracking`, etc.); enforce `cardinality`, `accepts`, and `requiresPublic`; wire `removeAllBindings` on resource delete.
- **Workflow integration:** replace URL columns for avatars/logos/banners with `ResourceBinding`s.
- **Copy-on-revoke (active refcounted snapshots):** when a grant is revoked (or source artifact deleted, or `ArtifactPermission.fromVersion` is moved forward to revoke access to older versions) and either an active `ResourceBinding` depends on it or `preserveOnRevoke = true`, fork a snapshot `Artifact` with immediately `active` `FileVersion`s `>= fromVersion` (or the versions being revoked) sharing the immutable refcounted object keys, owned by the grantee, and repoint dependent `ResourceBinding`s.
- **Single `FileVersion.status` sweeper:** background job handling stale `pending` uploads (adding a system transition path for `fail` in `fileVersionTransitions.ts`, deleting `uploads/{id}`, and deciding policy for empty zero-version file shells) and purging unreferenced deleted objects (`db.withDeleted` count of rows in `pending | active | purging` referencing `key` === 0 after retention, serialized per key).
- **Space transfer cascade:** update `transferSpace` with artifact grant cascade and per-dependent binding disposition (`FEAT-009` §15).
- **Cross-scope submit/adopt workflow:** personal draft → org/space submission → promote.
