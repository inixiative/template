# API-005: A route declares its permission; the route template runs the check

**Status**: 🚧 In Progress (`template#384` merged, backported as `kingdom#396`; shrink-path follow-up in `feat/shrink-self-authorized-routes`)
**Assignee**: Unassigned
**Priority**: Medium
**Created**: 2026-11-10
**Updated**: 2026-12-20

---

## Overview

Today each template route lists its own check: `middleware: [validatePermission('manage')]`, and a submodel route adds `submodel: Modules.x` beside it. A route that forgets the middleware has no check, and nothing can read from the route definition what it requires.

Zealot moved to declaring the permission as route config in [Zealot-Monorepo #2859](https://github.com/userevidence/Zealot-Monorepo/pull/2859) (ZLT-4135, merged 2026-11-10): a route sets `permission: 'read'` (an action on the loaded record) or `submodelPermission: 'manage'` (an action on a pseudo row placed under the loaded owner), and the route templates run the check through the permission engine (`apps/api/src/lib/auth/permissionAccess.ts`, `apps/api/src/lib/requestTemplates/*`). Person-only actions are `<verb>AsUser` actions with `actorIsUser` in the rebac schema, not route flags, so `userOnly` / `agentHidden` are gone. The engine and placement are the template's own (`validateSubmodelPermission`, `placeSubmodel`, `submodelOwnerWhere` came from here); only the way a route declares its permission differs.

Why: the check can't be forgotten, a CI rule can require every route to declare one, and a surface can answer from the route list what a caller can reach (Zealot's MCP tool list uses `actionReachable` for this). It touches every route, so it waits until #267 and its backport have landed, to avoid colliding with both.

## Objectives

- Every route declares `permission` or `submodelPermission` (or an explicit public/none) in its route template call; the template adds the check. No hand-listed `validatePermission` middleware.
- A test over the mounted OpenAPI spec (`apps/api/src/routes/openapiSecurity.test.ts`) fails an operation that declares none. It replaces the text-matching CI rule Zealot uses: the spec knows where a route is really mounted, and the declaration is published there as `x-permission` / `x-submodel-permission` / `x-authenticated` / `x-public` / `x-self-authorized`.
- Person-only checks live in the rebac schema (`actorIsUser`), as in Zealot.

---

## Tasks

- [x] Read Zealot #2859's route-template and `permissionAccess` changes; list what ports as is and what differs in template (route templates, `validatePermission`, `validateSubmodelPermission`, resource loading).
- [x] Add `permission` / `submodelPermission` to the template route config types and have `createRoute`, `readRoute`, `updateRoute`, `deleteRoute` and `actionRoute` run the check.
- [x] Move every route off `middleware: [validatePermission(...)]`.
- [x] Coverage: every route declares `permission`, `submodelPermission`, `authenticated`, `public`, `selfAuthorized` (typed against categorized `modules/selfAuthorizedRoutes/` and validated against `operationId`), `admin`, or `internal`; verified in `openapiSecurity.test.ts` + `no-manual-permission-middleware` CI rule.
- [x] Follow-up PR (shrink path): migrated all 5 `entitlementWriter` routes (`'delete'` on a token, `'changeEntitlements'` on a member row), all 5 `granteeCheckedList` ArtifactPermission routes (`submodelPermission: 'read'` placed by `relationToOwnerOrThrow`), and both `authenticatedOnly` routes (`authenticated: true` / `x-authenticated: true`), shrinking `selfAuthorizedRoutes` from 50 → 38 (7 → 4 categories); verified `rootCreate` (`organizationCreate`) and `transition` (`organizationUserUpdate` / `spaceUserUpdate`) remained self-authorized (`rootCreate` / `organizationCreate` was later superseded by deferred create authorization via `permission: 'create'` in #405).
- [ ] Revisit [API-004](./API-004-route-exposure-tags.md): Zealot's `x-user-only` / `x-agent-hidden` exposure tags are gone after #2859, so its tags-vs-registries question changes.
- [ ] Docs: `docs/claude/API_ROUTES.md`, `docs/claude/PERMISSIONS.md`; then backport to Kingdom and Tribe.
