# API-006: Public vs. private OpenAPI docs and SDK surface

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: Required before beta ends and before any public SDK release
**Created**: 2026-12-19
**Updated**: 2026-12-26

---

## Overview

Before beta ends, remove private operations from the public OpenAPI document and resolve how to generate a publishable SDK. Keep admin, internal and managed operations private, including downstream `Managed*` resources and `managed*` routes wherever they are mounted. Keep ordinary customer operations available even when they refer to a managed service.

### SDK publication blocker

The SDK generator builds from the full application independently of the HTTP docs. `packages/sdk` is private today, exports `./openapi.gen.json` directly and allows subpath imports. Filtering only the docs page would still leave private contracts in a published package. Decide which package stays private and how first-party clients retain their typed operations. Publishing an SDK is optional.

### Current state

- `apps/api/src/app.ts` exposes one unfiltered spec at `GET /openapi/docs` (`openApiDocumentJson`, built once at server start).
- `apps/api/scripts/generateOpenapiSpec.ts` calls `app.getOpenAPI31Document(...)` directly in-process to write `packages/sdk/openapi.gen.json` for `packages/sdk`.
- `/api/admin/*` routes are already included in both `/openapi/docs` and `packages/sdk`.
- `/api/internal/health` does not appear today only because it is mounted with plain `internalRouter.get(...)`. As soon as any `internal: true` route is built through `routeTemplates` and mounted via `autoRegisterInternalRoutes`, it will appear in `/openapi/docs` and `packages/sdk` with `security: [{ internalSecret: [] }]` (`internalSecret` is already registered in `securitySchemes`).
- No interactive OpenAPI viewer (e.g., Scalar) is mounted yet.

---

## Design Direction (keep it small, zero per-route config)

Use one public projection for both the served spec and public SDK generation. Use the existing route registration conventions to identify private operations. Keep runtime authorization independent of documentation visibility.

1. **Filtered public HTTP doc (`GET /openapi/docs`)**
   - Add a small pure filter (`filterPublicOpenApi(doc)`) over `app.getOpenAPI31Document(...)` that strips:
     - admin, internal and managed paths, including private operations under a versioned prefix,
     - private-only security schemes such as `internalSecret`,
     - private-only tags,
     - any named `components.schemas` reachable *only* from stripped paths (via a small `$ref` reachability walk, if any exist).
2. **Full doc for superadmins (and embedded superadmin viewer)**
   - Serve the unfiltered `app.getOpenAPI31Document(...)` behind `validateSuperadmin` (e.g. `GET /api/admin/openapi`, authenticating with the caller's superadmin JWT/token rather than exposing admin/internal shapes anonymously).
   - Optionally embed or link a superadmin-authenticated docs viewer inside `apps/superadmin` pointing at the full spec (passing the superadmin bearer token). Note: keep viewer footprint light — don't add heavy runtime config.
3. **SDK surface split (the real decision before external exposure)**
   - Today `apps/web`, `apps/admin`, and `apps/superadmin` all consume `packages/sdk` generated from the full spec.
   - Exclude admin, internal and managed operations and their private types from the public package.
   - Decide between:
     - **Option A:** Separate public SDK (`packages/sdk` generated from `filterPublicOpenApi`) vs. private monorepo SDK (`packages/sdk-internal` or `packages/sdk-admin` generated from the full spec).
     - **Option B:** Keep `packages/sdk` monorepo-only and publish a separate thin public SDK package generated from the filtered spec.
   - Note: internal services *do* want typed clients for `/api/internal/*` once internal `.openapi(...)` routes exist, so generating from the full spec remains valuable internally.
4. **Tests (`apps/api/src/routes/openapiSecurity.test.ts`)**
   - Run the full-app authorization & security invariant tests against `app.getOpenAPI31Document(...)`.
   - Assert `GET /openapi/docs` returns only public operations and their dependencies. Include a managed fixture and a shared schema used by both audiences.
   - Assert the superadmin full-doc endpoint rejects non-superadmins with `403` and returns the full spec for superadmins.

---

## Tasks

- [ ] Add `filterPublicOpenApi` with private component pruning and wire `GET /openapi/docs` to it.
- [ ] Add a superadmin-gated full OpenAPI endpoint (e.g. `GET /api/admin/openapi`) and decide whether `apps/superadmin` embeds a viewer for it.
- [ ] Resolve the SDK split before beta ends. Verify that first-party apps and internal services still build.
- [ ] Pack the proposed public SDK locally and test it in a clean consumer. Check the shipped JSON, generated methods, types, schemas and subpath exports for private operations and private-only dependencies. Confirm a public operation still works. Run this check before any public release.
- [ ] Check WebSocket and flow operation lookup (`resolveOperation`) against the split so existing authorized calls still resolve without making private operations discoverable.
- [ ] Update `openapiSecurity.test.ts` to cover both full-app invariants and public-doc filtering.
- [ ] Update `docs/claude/API_ROUTES.md`.

---

## Open Questions

- Should `GET /api/internal/openapi` also exist (gated by `validateInternalSecret`), or is build-time `app.getOpenAPI31Document(...)` + superadmin `GET /api/admin/openapi` sufficient?
- When embedding a docs viewer in `apps/superadmin`, which viewer fits our bundle/auth model best (sending a superadmin Bearer token rather than cookies)?
- Does `packages/sdk` become the public SDK (with `apps/admin` and `apps/superadmin` moving to a private admin SDK), or do we publish a separate public SDK package?
