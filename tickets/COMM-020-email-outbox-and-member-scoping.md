# COMM-020: Communication outbox and member-scoped email views

**Status**: ✅ Done
**Priority**: Medium
**Created**: 2026-12-27
**Updated**: 2026-12-29

## Problem

`Communications → Emails` routed `/communications/emails/outbox` to a `<ComingSoon />` placeholder, and while `EmailTemplate`, `EmailComponent`, and `@template/email`'s cascade already supported `OrganizationUser` and `SpaceUser` owners (`SpaceUser → OrganizationUser → User → default`), only `me`, `organization`, `space`, and `admin` API routes existed.

When working inside an organization or space (any non-personal context), a user should be able to view and manage both the tenant's outbound communications / emails (`Organization` / `Space`) and their own member-scoped ones (`OrganizationUser` / `SpaceUser`), matching how `IntegrationsPage`, `ProjectsPage`, `TokensPage`, and `SettingsPage` split tenant and member ownership.

## Scope (Shipped)

### 1. Outbox (`/communications/outbox`) & `CommunicationLog` `readLens`
- Added `'db:CommunicationLog'` to `packages/permissions/src/rebac/schema.ts` (`read` requires `operate` on `User`/`Organization`/`Space` senders, and `operate` or tenant `own` on `OrganizationUser`/`SpaceUser` senders; `platform`/`admin` remain superadmin-only).
- Extended `relationToOwner` to resolve a unique polymorphic-axis relation (`CommunicationLog → User` via `senderUser` on `senderModel`, ignoring un-axed `recipientUser`).
- Added shared `communicationLogListFilterLens` (exposing `emailTemplate` and `componentVersions.emailComponent` sources) and `communicationLogReadResponseSchema` (`id`, `createdAt`, `sentAt`, `channel`, `kind`, `sendKey`, `address`, `status`, `reasonCode`, `error`, `emailTemplateId` — never `evaluatedMjml`/`variables`).
- Added owner-scoped `CommunicationLog` read-many and `readLens` endpoints alongside admin:
  - `meReadManyCommunicationLogs`, `meReadLensCommunicationLog`
  - `organizationReadManyCommunicationLogs`, `organizationReadLensCommunicationLog`
  - `organizationUserReadManyCommunicationLogs`, `organizationUserReadLensCommunicationLog`
  - `spaceReadManyCommunicationLogs`, `spaceUserReadLensCommunicationLog`, `spaceReadLensCommunicationLog`, `spaceUserReadManyCommunicationLogs`
  - `adminCommunicationLogReadLens`
- Extracted shared `CommunicationLogTable` (search, channel, status, template, and component filters driven by `readLens`) used by both `EmailLogPage` and `OutboxPage`.
- Lifted Outbox directly under `Communications → Outbox` (`/communications/outbox`, splitting tenant and member outboxes via `TenantOwnerTabs` in non-personal contexts), removed the `/communications/emails/outbox` placeholder, and kept `/communications` redirecting to `/communications/inquiries/received` and `/communications/emails` to `/communications/emails/templates`.

### 2. Member-scoped email templates & components
- Updated `emailResourceActions.create` in `packages/permissions/src/rebac/schema.ts` to `integrationAdministering.create` so `member`+ can create/preview/readLens their own `OrganizationUser` / `SpaceUser` templates and components while keeping `viewer` and other admins/members blocked.
- Added 12 member owner routes under `apps/api/src/modules/organizationUser/` and `apps/api/src/modules/spaceUser/`:
  - `organizationUser{ReadMany,Create,Preview,ReadLens}EmailTemplate`, `organizationUser{ReadMany,Create}EmailComponent`
  - `spaceUser{ReadMany,Create,Preview,ReadLens}EmailTemplate`, `spaceUser{ReadMany,Create}EmailComponent`
- Updated `emailTemplateQueries` and `emailComponentQueries` to `makeContextQueries<{ ownerModel?: OwnerModel }>()` and threaded `ownerModel` through `EmailTemplateEditor`, `EmailComponentEditor`, `EmailEditorControls`, and `EmailPreview`.
- Wrapped `EmailTemplatesPage` and `EmailComponentsPage` in `TenantOwnerTabs` for `organization` and `space` contexts under the existing two-chain isolation (`COMM-003`).

## Related
- [COMM-003](./COMM-003-sender-and-communication-log.md) (strict two-chain email ownership & `CommunicationLog`)
- `apps/web/app/routes/_authenticated/communications/outbox.tsx`
- `packages/ui/src/components/layout/TenantOwnerTabs.tsx`
- `packages/ui/src/lib/authenticatedContextToOwner.ts`
- `packages/ui/src/lib/tenantContext.ts`
