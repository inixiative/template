# FEAT-032: File Browser & Sharing UI

> **Status:** Open (split from `tickets/archived/FEAT-009-file-management.md`)
> **Depends on:** `tickets/archived/FEAT-009-file-management.md`, `tickets/archived/FEAT-029-file-storage-and-versioning.md`

## Scope

Frontend file management and sharing experience built on the `Artifact`, `ArtifactPlacement`, and `ArtifactPermission` APIs:

- **Split-pane file browser:** owner root view (`GET /{owner}/artifactPlacements`, returning both owned items and external pins/reshares with `placement.id`, `placement.readAccess`, and `placement.operateAccess`), folder navigation (`GET /artifact/:id` 1-step `artifactPlacementsAsArtifact` + `artifactPlacementsAsContainer` with placement `id`/`readAccess`/`operateAccess` and nested `artifact` / `containerArtifact`), flat search view (`GET /{owner}/artifacts`), and pinned **"Shared with me"** view (`GET /{owner}/artifactPermissions`) with place-into-folder / pin-at-root (`POST /artifact/:id/artifactPlacements`) and leave-share actions.
- **Inline hover permission/access toggle:** quick hover control on each row (placement in root or folder) to switch placement access (`readAccess`: `inherit` / `private` / `tenant` / `public`; `operateAccess`: `inherit` / `private` / `tenant` — root rows omit `inherit`, `User` omits `tenant`) via `PATCH /artifactPlacement/:id` and open a lightweight permissions popover (`POST/PATCH/DELETE /artifactPermission`).
- **Search & filtering:** simple and advanced search (`GET /{owner}/artifacts?search=...` / `searchFields` via `filterLens`), sorting, pagination.
- **Sharing & permissions UI:** grant/update/revoke `ArtifactPermission`s (including `expiresAt`, `fromVersion`), manage `ResourceBinding`s (including `mediaSettings`, `preserveOnRevoke`), placement access toggles (`readAccess` / `operateAccess`), and ownership transfer (`transferArtifact` Inquiry — including multi-select bulk send and bulk receive over `/v1/batch`, and future transfer access modes + member-workspace transfers).
- **Clear distinction between removing a placement vs deleting an artifact:** In folders, make "Remove from folder" (`DELETE /artifactPlacement/:id`, which reparents to root if it was the last folder) clearly distinct from "Delete" (`DELETE /artifact/:id`, which deletes the item everywhere). At root (when it is the artifact's sole same-owner placement), hide "Remove placement" and offer "Delete" (`DELETE /artifact/:id`), since the API refuses removing a sole root placement (`422`).
- **Uploads, versions & previews:** presigned upload dropzone, version history/restore UI, metadata extraction & thumbnail/preview derivatives, bulk move (`POST /artifactPlacement/:id/move`) / delete (using `exclusive` children + `/v1/batch`), notifications, and storage quotas.
