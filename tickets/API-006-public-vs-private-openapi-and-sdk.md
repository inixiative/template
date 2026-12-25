# API-006: Public vs. private OpenAPI docs and SDK surface

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: Low (pre-launch / before exposing public docs or external SDK)
**Created**: 2026-12-19
**Updated**: 2026-12-19

---

## Overview

With API-005 (PR #384), the generated OpenAPI 3.1 spec has become a rich, legible contract carrying `x-permission`, `x-submodel-permission`, `x-authenticated`, `x-public`, `x-self-authorized`, `x-forbid-*`, and `x-require-recent-two-factor`. That makes it genuinely useful to publish for external API consumers and to back a public SDK — which forces a clean separation between **public `/api/v1/*`** and **private `/api/admin/*` + `/api/internal/*`** surfaces.

### Current state

- `apps/api/src/app.ts` exposes one unfiltered spec at `GET /openapi/docs` (`openApiDocumentJson`, built once at server start).
- `apps/api/scripts/generateOpenapiSpec.ts` calls `app.getOpenAPI31Document(...)` directly in-process to write `packages/sdk/openapi.gen.json` for `packages/sdk`.
- `/api/admin/*` routes are already included in both `/openapi/docs` and `packages/sdk`.
- `/api/internal/health` does not appear today only because it is mounted with plain `internalRouter.get(...)`. As soon as any `internal: true` route is built through `routeTemplates` and mounted via `autoRegisterInternalRoutes`, it will appear in `/openapi/docs` and `packages/sdk` with `security: [{ internalSecret: [] }]` (`internalSecret` is already registered in `securitySchemes`).
- No interactive OpenAPI viewer (e.g., Scalar) is mounted yet.

---

## Design Direction (keep it small, zero per-route config)

The path prefix (`/api/admin`, `/api/internal`) is already the boundary — no new route flags or allowlist files should be needed.

1. **Filtered public HTTP doc (`GET /openapi/docs`)**
   - Add a small pure filter (`filterPublicOpenApi(doc)`) over `app.getOpenAPI31Document(...)` that strips:
     - paths starting with `/api/admin` or `/api/internal`,
     - the `internalSecret` entry from `components.securitySchemes`,
     - `OpenApiTags.admin` and `OpenApiTags.internal` from `tags`,
     - any named `components.schemas` reachable *only* from stripped paths (via a small `$ref` reachability walk, if any exist).
2. **Full doc for superadmins (and embedded superadmin viewer)**
   - Serve the unfiltered `app.getOpenAPI31Document(...)` behind `validateSuperadmin` (e.g. `GET /api/admin/openapi`, authenticating with the caller's superadmin JWT/token rather than exposing admin/internal shapes anonymously).
   - Optionally embed or link a superadmin-authenticated docs viewer inside `apps/superadmin` pointing at the full spec (passing the superadmin bearer token). Note: keep viewer footprint light — don't add heavy runtime config.
3. **SDK surface split (the real decision before external exposure)**
   - Today `apps/web`, `apps/admin`, and `apps/superadmin` all consume `packages/sdk` generated from the full spec.
   - If/when we expose an SDK to external users, `/api/admin/*` and `/api/internal/*` types and client methods cannot ship in the public package.
   - Decide between:
     - **Option A:** Separate public SDK (`packages/sdk` generated from `filterPublicOpenApi`) vs. private monorepo SDK (`packages/sdk-internal` or `packages/sdk-admin` generated from the full spec).
     - **Option B:** Keep `packages/sdk` monorepo-only and publish a separate thin public SDK package generated from the filtered spec.
   - Note: internal services *do* want typed clients for `/api/internal/*` once internal `.openapi(...)` routes exist, so generating from the full spec remains valuable internally.
4. **Tests (`apps/api/src/routes/openapiSecurity.test.ts`)**
   - Run the full-app authorization & security invariant tests against `app.getOpenAPI31Document(...)`.
   - Assert `GET /openapi/docs` returns zero `/api/admin` or `/api/internal` paths, omits `internalSecret`, and omits `admin`/`internal` tags.
   - Assert the superadmin full-doc endpoint rejects non-superadmins with `403` and returns the full spec for superadmins.

---

## Tasks

- [ ] Add `filterPublicOpenApi` (~15–30 lines, including `$ref` pruning if admin/internal named schemas exist) and wire `GET /openapi/docs` to it.
- [ ] Add a superadmin-gated full OpenAPI endpoint (e.g. `GET /api/admin/openapi`) and decide whether `apps/superadmin` embeds a viewer for it.
- [ ] Decide the SDK split before publishing any customer-facing SDK (`public` vs `admin`/`internal` generation).
- [ ] Update `openapiSecurity.test.ts` to cover both full-app invariants and public-doc filtering.
- [ ] Update `docs/claude/API_ROUTES.md`.

---

## Open Questions

- Should `GET /api/internal/openapi` also exist (gated by `validateInternalSecret`), or is build-time `app.getOpenAPI31Document(...)` + superadmin `GET /api/admin/openapi` sufficient?
- When embedding a docs viewer in `apps/superadmin`, which viewer fits our bundle/auth model best (sending a superadmin Bearer token rather than cookies)?
- Does `packages/sdk` become the public SDK (with `apps/admin` and `apps/superadmin` moving to a private admin SDK), or do we publish a separate public SDK package?
