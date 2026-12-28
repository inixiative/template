# COMM-020: Email outbox and member-scoped email views

**Status**: 📋 Planned
**Priority**: Medium
**Created**: 2026-12-27
**Updated**: 2026-12-27

## Problem

`Communications → Emails` currently routes `/communications/emails/outbox` to a `<ComingSoon />` placeholder and defaults `/communications/emails` to `/templates`. In addition, while `EmailTemplate`, `EmailComponent`, and `@template/email`'s cascade already support `OrganizationUser` and `SpaceUser` owners (`SpaceUser → OrganizationUser → User → default`), only `me`, `organization`, `space`, and `admin` API routes exist today.

When working inside an organization or space (any non-personal context), a user should be able to view and manage both the tenant's emails (`Organization` / `Space`) and their own member-scoped emails (`OrganizationUser` / `SpaceUser`), matching how `IntegrationsPage`, `ProjectsPage`, `TokensPage`, and `SettingsPage` split tenant and member ownership.

## Scope

### 1. Outbox (`/communications/emails/outbox`)
- Add owner-scoped `CommunicationLog` read-many endpoints alongside `adminCommunicationLogReadMany`:
  - `meReadManyCommunicationLogs`
  - `organizationReadManyCommunicationLogs`, `organizationUserReadManyCommunicationLogs`
  - `spaceReadManyCommunicationLogs`, `spaceUserReadManyCommunicationLogs`
- Build `EmailOutboxPage` (reusing the delivery status badges/filters pattern from `EmailLogPage`) scoped to the active context.
- In non-personal contexts (`organization` / `space`), split tenant and member outboxes with `TenantOwnerTabs` (`<Tenant>` vs `Yours in <Tenant>` via `useHasTenantMembership`).
- Update `/communications/emails` index redirect from `/communications/emails/templates` to `/communications/emails/outbox` once live.

### 2. Member-scoped email templates & components
- Add missing member owner routes under `apps/api/src/modules/organizationUser/` and `apps/api/src/modules/spaceUser/` delegating to the existing `fetchEmailTemplatesAtOwner`, `saveEmailTemplateAtOwner`, `fetchEmailComponentsAtOwner`, `saveEmailComponentAtOwner`, preview, and read-lens services:
  - `organizationUser{ReadMany,Create,Preview,ReadLens}EmailTemplate`, `organizationUser{ReadMany,Create}EmailComponent`
  - `spaceUser{ReadMany,Create,Preview,ReadLens}EmailTemplate`, `spaceUser{ReadMany,Create}EmailComponent`
- Update `emailTemplateQueries` and `emailComponentQueries` to `makeContextQueries<{ ownerModel?: OwnerModel }>()` using `myOrganizationUser` / `mySpaceUser` and `authenticatedContextToOwnerColumns(context, userId, ownerModel)`.
- Wrap `EmailTemplatesPage` and `EmailComponentsPage` in `TenantOwnerTabs` for `organization` and `space` contexts so tenant and member templates/components sit side by side cleanly under the existing two-chain isolation (`COMM-003`).

## Related
- [COMM-003](./COMM-003-sender-and-communication-log.md) (strict two-chain email ownership & `CommunicationLog`)
- `apps/web/app/routes/_authenticated/communications/emails/outbox.tsx`
- `packages/ui/src/components/layout/TenantOwnerTabs.tsx`
- `packages/ui/src/lib/authenticatedContextToOwner.ts`
- `packages/ui/src/lib/tenantContext.ts`
