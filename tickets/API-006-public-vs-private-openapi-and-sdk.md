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

The SDK generator builds from the full application independently of the HTTP docs. `packages/sdk` is private today, exports `./openapi.gen.json` directly and allows subpath imports. Filtering only the docs page would still leave private contracts in a published package. Keep the full SDK private for first-party clients. Publishing an SDK is optional.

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
     - components outside the public dependency graph. Start at the retained operations and follow references transitively, including shared schemas, responses, parameters and required security schemes.
2. **Full doc for superadmins (and embedded superadmin viewer)**
   - Serve the unfiltered `app.getOpenAPI31Document(...)` behind `validateSuperadmin` (e.g. `GET /api/admin/openapi`, authenticating with the caller's superadmin JWT/token rather than exposing admin/internal shapes anonymously).
   - Optionally embed or link a superadmin-authenticated docs viewer inside `apps/superadmin` pointing at the full spec (passing the superadmin bearer token). Note: keep viewer footprint light — don't add heavy runtime config.
3. **Preferred approach — one SDK generator with two build targets**
   - Keep one repository, one set of route definitions and one generator. Both targets start from the full OpenAPI specification.
   - **Internal** — Continue generating the full private SDK for first-party apps and services.
   - **Public** — Feed the exact same filtered specification to the public docs and SDK generator. Generate into a clean staging directory so stale internal files cannot be included. No separately maintained SDK is needed.
   - Pack the staged output once. Inspect and test that tarball, then publish only that verified artifact if a release is requested. Never rebuild between verification and publication.
4. **Tests (`apps/api/src/routes/openapiSecurity.test.ts`)**
   - Run the full-app authorization & security invariant tests against `app.getOpenAPI31Document(...)`.
   - Assert `GET /openapi/docs` returns only public operations and their dependencies. Include a managed fixture and a shared schema used by both audiences.
   - Assert the superadmin full-doc endpoint rejects non-superadmins with `403` and returns the full spec for superadmins.

---

## Tasks

- [ ] Add `filterPublicOpenApi` with private component pruning and wire `GET /openapi/docs` to it.
- [ ] Add a superadmin-gated full OpenAPI endpoint (e.g. `GET /api/admin/openapi`) and decide whether `apps/superadmin` embeds a viewer for it.
- [ ] Build both targets before beta ends. Verify first-party apps still build against the full SDK and that the public build consumes exactly the document served publicly.
- [ ] Inspect the packed public tarball and install it in a clean consumer. Reject the full-spec JSON anywhere in the archive, private operations, private types or schemas, and imports or subpath exports that expose them. Test a public operation with a shared schema. Gate publication on verification of that exact tarball.
- [ ] Check WebSocket and flow operation lookup (`resolveOperation`) against the split so existing authorized calls still resolve without making private operations discoverable.
- [ ] Update `openapiSecurity.test.ts` to cover both full-app invariants and public-doc filtering.
- [ ] Update `docs/claude/API_ROUTES.md`.

---

## Open Questions

- Should `GET /api/internal/openapi` also exist (gated by `validateInternalSecret`), or is build-time `app.getOpenAPI31Document(...)` + superadmin `GET /api/admin/openapi` sufficient?
- When embedding a docs viewer in `apps/superadmin`, which viewer fits our bundle/auth model best (sending a superadmin Bearer token rather than cookies)?
