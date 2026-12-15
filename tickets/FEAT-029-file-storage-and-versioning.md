# FEAT-029: File Storage, Upload/Download & FileVersion Lifecycle

> **Status:** In Progress (branch `feat/file-storage-and-versioning`)
> **Depends on:** `tickets/FEAT-009-file-management.md` (Artifact graph & permissions), `tickets/INFRA-011-railway-buckets.md`
> **Deferred to follow-ups:** Cloudflare public CDN serving & `Cache-Tag` purge (`tickets/INFRA-010-cloudflare-waf-and-asset-serving.md`), multipart/resumable uploads (when a consumer needs >100 MiB resumable uploads), `ResourceBinding` / copy-on-revoke / orphan sweeper (`tickets/FEAT-030-resource-bindings-and-lazy-copy.md`)

## Scope (Shipped)

- **Dropped empty `model File`:** `FileVersion` hangs directly off `Artifact` (`artifactId`, `@@unique([artifactId, version])`), eliminating an empty 1:1 join table, preventing cross-owner `sourceFileId` leaks, and making `FileVersion → Artifact` a 1-hop `ParentEdgeRegistry` edge so `FileVersion` audit rows surface in `Artifact` audit history.
- **User bucket only (`fileStorageKeyNamespace`):** All file versions store bytes in `'user'` using flat opaque keys (`uploads/{fileVersionId}` for pending uploads, `objects/{uuid}` for immutable confirmed bytes). No `bucket` column on `FileVersion`.
- **Canonical `StorageClient`:** Lifted `putObject`, `fetchObjectBytesOrThrow`, `fetchObjectSha256OrThrow`, and URL-encoded `CopySource` from Kingdom; added `responseContentDisposition` and `responseContentType` to `PresignGetInput`.
- **Upload + copy-then-verify confirm:** Create `kind: 'file'` via existing `POST /v1/{owner}/artifacts`, allocate pending `FileVersion` + exact-size presigned POST via `POST /v1/artifact/{id}/fileVersions` (with optional `description`), and confirm via `POST /v1/fileVersion/{id}/confirm` (copies staging → per-attempt `objects/{uuid}`, verifies size & SHA-256 on the immutable object, transitions `pending → active` via `assertTransition`, deletes staging key on commit; size/SHA-256 mismatch transitions `pending → failed`).
- **One copy behavior & reverts:** `POST /v1/fileVersion/{id}/revert` (with optional `description`) and `copyArtifact` (preserving `description`) both write immediately `active` `FileVersion` rows referencing immutable refcounted object keys.
- **Permissions & `fromVersion`:** Exported `artifactMinimumReadableVersion` beside `artifactEffectiveRole`, enforced across download, inline `fileVersions` on `GET /v1/artifact/{id}` (active, newest-first, omitting `key`), revert, confirm, copy, and `ArtifactPermission` grant create/update (closing grant-widening). `db:FileVersion` delegates `read` and `operate` to `artifact` in `schemaMap`.
- **Private & public downloads:** `GET /v1/artifact/{id}/download` (latest active) and `GET /v1/fileVersion/{id}/download` (specific version) serve both authenticated private/tenant/shared callers and anonymous `public` callers via 15-minute presigned GET URLs with safe-inline MIME allowlist (forcing `attachment` for HTML/SVG/JS) and RFC 5987 `Content-Disposition`.
- **Audit trail:** `FileVersion` added to `AUDIT_ENABLED_MODELS` (auditing create, confirm, fail, and revert under the `Artifact` tenant context); downloads emit structured `artifact.download` logs.
