# TODO

<!-- toc:start -->

## Contents

- [Launch priorities](#launch-priorities)
- [Security](#security)
- [In Progress](#in-progress)
- [Type Errors](#type-errors)
- [Future Work](#future-work)
  - [Mutation Lifecycle](#mutation-lifecycle)
  - [Features](#features)
  - [Frontend](#frontend)
  - [Database](#database)
  - [Developer Experience](#developer-experience)
  - [Infrastructure](#infrastructure)
  - [Modules to Port](#modules-to-port)
- [Notes](#notes)
  - [Auth Documentation](#auth-documentation)
  - [Optimistic Updates](#optimistic-updates)

<!-- toc:end -->

## Launch priorities

See the [roadmap](./FEATURES.md#coming-soon-ticketed-roadmap) for shipped work and next steps. Finish files and billing first while work on the email builder continues. Custom fields and forms come next, followed by segment editing. Explore multi-step workflows separately. Defer feature flags and revisit notifications with mobile. Track [CI and deployment](./tickets/INFRA-003-cicd.md) separately.

## Security

- [x] **WS subscription authorization** — `canSubscribe` checks a registered operation through
  its real HTTP route using the connection's credentials. Unknown/malformed channels and
  unauthorized reads are rejected; effective identity changes drop existing subscriptions.
  Covered by `apps/api/src/ws/probe.test.ts`. See [WEBSOCKETS.md](docs/claude/WEBSOCKETS.md).

## In Progress

- [x] Token permission tests - comprehensive tests for OrganizationUser and SpaceUser tokens
- [x] setupSpacePermissions - space-level permission setup mirroring org pattern
- [ ] Decide which checks run on PRs, how previews work and which checks gate deployment ([INFRA-003](./tickets/INFRA-003-cicd.md)).
- [ ] Platform baseline decision (hosting + DB + observability)
- [ ] TanStack Start re-evaluation for `apps/web` (clean migration or full rollback)

## Type Errors

- [x] Implicit `any` types in webhooks/sendWebhook/redactUser
- [x] Redis `EX` typing in auth.ts
- [x] adminCacheClear route/controller body schema mismatch
- [ ] packages/db circular type refs (pre-existing, low priority)

## Future Work

### Mutation Lifecycle

- [ ] Transaction timeout estimation for `updateManyAndReturn`
- [ ] Handle Prisma comparative operators (increment, decrement) in rules validation
- [ ] Batching for large recordsets in hooks

### Features

- [ ] Unified auth system (AUTH-002)
  - [ ] Single `authenticate(method, credentials)` interface for all auth types
  - [ ] Auth methods discovery endpoint (`/auth/methods`)
  - [ ] Support email/password, OAuth (Google, GitHub, Microsoft), SSO/SAML
  - [ ] Domain-based auth routing (email domain → SSO provider)
  - [ ] Dynamic UI that renders available auth methods
  - [ ] Move auth methods into Zustand (remove createAuthClient prop pattern)
  - [ ] Standardized sign-in/sign-up experience across all methods
- [ ] Deferred. [Feature flags](./tickets/FEAT-003-feature-flags.md) select typed values through ordered segments. [Inheritance](./tickets/FEAT-022-feature-flag-inheritance.md) is separate.
- [x] Wire up WebSocket event handlers — app-event `websocket` bridge live (`makeAppEvent` → `sendToChannel`); refetch triggers consumed by FE `addLiveQuery`. (Subscribe authorization also shipped; see Security section)
- [ ] Optional modules system (opt-in features)
- [ ] [Localization](./tickets/FEAT-006-localization.md)
- [ ] Mermaid diagram support in markdown

### Frontend

- [ ] Component library
  - [ ] Test coverage for conditional props (`show`, `disabled`, `disabledText`)
  - [ ] Ladle stories for shared components
  - [ ] Assess shared checkbox, radio and switch controls against existing forms
  - [ ] Form components (FormField, FormError, FormLabel with validation)
  - [x] Responsive Drawer component - should become Dialog on small screens
- [ ] Admin app UI
  - [ ] Organization management pages
  - [ ] Space management pages
  - [ ] User management pages
  - [ ] Analytics/metrics dashboards
  - [ ] Feature flag management UI
- [ ] Superadmin app UI
  - [ ] Platform overview dashboard
  - [ ] All organizations view
  - [ ] System metrics and health
  - [ ] Platform-wide feature flags
  - [ ] Support/inquiry queue
- [ ] White-label/theming
  - [ ] Per-space theme configuration (colors, logo, fonts)
  - [ ] Theme preview in admin
  - [ ] CSS variables for dynamic theming
  - [ ] Custom domain mapping
- [ ] E2E testing
  - [ ] Playwright setup (`tests/e2e/`)
  - [ ] Critical user flows (signup, login, org creation, context switching)
  - [ ] Permission-gated UI tests
- [ ] Verify shareable list state and Back navigation on pages that use filters and pagination.
- [ ] [Visual permissions builder](./tickets/FEAT-008-permissions-builder.md)

### Database

- [ ] Exactly-one-FK guards on polymorphic models: declare them as `checkConstraints` in `packages/db/prisma-ddl.config.ts`.

### Developer Experience

- [x] Password seeding script for test users (hash "asd123!" and insert into Account table)
- [ ] Init script for new forks (`bun run init`) - should configure Doppler
- [ ] Localtunnel helper for webhook testing (ref: Carde)
- [ ] Add Artillery for load testing (`tests/load/`)
- [x] [Turborepo migration](./tickets/archived/DEV-001-turborepo-migration.md)
- [x] [Default sorting and sortable table headers](https://github.com/inixiative/template/pull/451)
- [ ] Pen testing setup (consider Autonoma)
- [ ] Create/maintain `scripts/scratch/` for experimental scripts (keep production script paths clean)
- [ ] CI hygiene pass: remove/relocate generated or accidental cruft before each merge

### Infrastructure

- [ ] Auto-generated admin UI (Django Admin style)
  - Schema → generated CRUD UI
  - Based on Prisma model definitions
  - Auto forms, lists, filters, search
- [ ] **Lens: JSON sub-key authority (pick-only)** — `@inixiative/json-rules`. JSON columns are fully open today (column-level pick/omit works; any dotted sub-path under a visible Json column is allowed via `acceptsSubPath` + `checkRuleAgainstLens`). When a consumer needs per-key control (permissions / email builder exposing partial JSON), add sub-key authority to the narrowing:
  - **Allowlist only (pick), never omit** — JSON keys are unbounded, so a denylist leaks (`metadata.secret` omitted, `metadata.secrets`/future keys slip through).
  - **Default stays fully open** — opt-in per narrowing.
  - **Two costs:** the *gate* (which sub-paths a rule may reference — cheap, extend `walkLensPath`) vs *redaction* (stripping hidden keys from returned data — the real work: `exposedSurface`/`prune`/`omitSensitiveFieldsFromLens` + `toSql`/`toPrisma` JSON projection via `#-`/`jsonb_path_query`). Gate-without-redaction is not isolation.
  - Drive from a real consumer so the shape is grounded, not speculative.

### Modules to Port

- [ ] Notes system
- [ ] Properly implement remaining inquiry features
  - [ ] Migrate inquiry status lifecycle onto `@inixiative/transitions` (lib is complete) — `available()` powers the approval action surface (gate + affordance); inquiry handlers keep the resolution side effects. Maps ~1:1; see FEAT-018.

---

## Notes

### Auth Documentation
- Done: a person presents a self-issued JWT and a program an API token, both bearer-only (docs/claude/AUTH.md). A BetterAuth session exists only for the sign-in handshake; cookies and sessions never authenticate an API request

### Optimistic Updates
- ✅ Already implemented in `@template/shared`
- Pattern: Update cache before API call, rollback on error
- Used with TanStack Query invalidation
