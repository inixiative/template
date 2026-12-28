# FEAT-041: Profiles and Settings Across All Contexts

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: High (MVP polish)
**Created**: 2026-12-28
**Updated**: 2026-12-28
**Related**: [FEAT-029](./FEAT-029-settings-pages-and-provider-families.md), [FEAT-030](./FEAT-030-resource-bindings-and-lazy-copy.md), [FEAT-040](./FEAT-040-transfer-space-merge-org-merge-user.md), [COMM-008](./COMM-008-email-change-resync-login-contact.md)

---

## Overview

Finish the Profile and Settings experiences coherently across every context (`User`, `Organization`, `Space`, and member scopes `OrganizationUser` / `SpaceUser`) so there are no read-only placeholders, missing account mutations, or half-wired theme/settings controls.

Today:
- `UserProfilePage` shows `<ProfileFormCard readOnlyMessage="User profile editing coming soon" />` (no `PATCH /api/v1/me` route or profile editor), and BetterAuth's account-linking endpoint was disabled with session auth and has no JWT-authenticated replacement yet.
- `OrganizationProfilePage` and `SpaceProfilePage` only edit `name` and `slug` — no avatar/logo bindings (`ResourceBinding`), no contact management, no danger zone (delete / merge / transfer), and `useApplySpaceThemeCssVariables` writes `--space-primary1` / `--space-primaryForeground` instead of `--space-primary-1` / `--space-primary-foreground` (and isn't wired to real persisted space theme settings).
- `SettingsPage` renders `SettingTreeView` for the active tenant and optional member scope, but `template` currently ships only one setting piece (`localization.ts`), and member-scoped settings still pass `ownership={{ ownedByMyMembership: true }}` instead of explicit `ownerModel`.

## Scope

### 1. User context (`/settings/profile`, `/settings/settings`)
- Add `PATCH /api/v1/me` (profile update: `name`, display fields) and wire `UserProfilePage` so `ProfileFormCard` is editable instead of read-only.
- User avatar via `ResourceBinding` (once `FEAT-030` lands).
- Email change flow + login contact resync ([COMM-008](./COMM-008-email-change-resync-login-contact.md)).
- JWT-authenticated OAuth account linking / unlinking card alongside `ChangePasswordCard` and `TwoFactorSecurityCard`.
- User contacts section (`Contact` CRUD) and account redaction / danger zone (`meRedact`).
- Personal `User` settings tree entries.

### 2. Organization context (`/settings/profile`, `/settings/settings`)
- Organization logo / branding via `ResourceBinding`.
- Organization contacts section (`Contact` CRUD).
- Organization settings tree entries + tenant permission rules summary/entry point (aligned with `FEAT-008` when visual permissions builder ships).
- Danger zone: delete organization (and merge organization entry point per [FEAT-040](./FEAT-040-transfer-space-merge-org-merge-user.md)).

### 3. Space context (`/settings/profile`, `/settings/settings`)
- Space logo via `ResourceBinding`.
- Space theme settings persisted on `Space` settings tree and wired through `useApplySpaceThemeCssVariables` (fixing `--space-primary-1` and `--space-primary-foreground` in light and dark themes, including portaled dialogs and context switches).
- Space contacts section (`Contact` CRUD).
- Danger zone: delete space (and transfer space once re-enabled per [FEAT-040](./FEAT-040-transfer-space-merge-org-merge-user.md)).

### 4. Membership scopes (`OrganizationUser`, `SpaceUser`)
- Standardize member settings / profile cards on explicit per-context `ownerModel` (`['Organization', 'OrganizationUser']`, `['Space', 'SpaceUser']`).
- Clear UX split between tenant settings (`Organization` / `Space`) and member preferences (`OrganizationUser` / `SpaceUser`), plus leave-organization / leave-space actions.

### 5. Settings tree parity across pages
- Keep `SETTING_TREES` as one tree per owning model (per [FEAT-029](./FEAT-029-settings-pages-and-provider-families.md)), exposing domain branches on their dedicated pages (e.g., billing on `/billing`) and general settings on `/settings/settings`.

## Definition of Done

- [ ] No `"coming soon"` or stubbed read-only profile cards remain across `User`, `Organization`, or `Space`.
- [ ] `PATCH /api/v1/me` and JWT-authenticated OAuth account linking are implemented, SDK-generated, and tested.
- [ ] Space theme variables (`--space-primary-1`, `--space-primary-foreground`) are wired to real space settings and verified in Chromium (light + dark + portals).
- [ ] Profile avatars/logos use `ResourceBinding` (no bespoke image URL columns).
- [ ] Settings and profile pages are covered by UI + API tests across all contexts (`User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`).
