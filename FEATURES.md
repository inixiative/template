# Template Features

<!-- toc:start -->

## Contents

- [How to Read This](#how-to-read-this)
- [Core Platform](#core-platform)
- [API Architecture & Routing](#api-architecture--routing)
- [Authentication](#authentication)
  - [Person JWT (BetterAuth sign-in)](#person-jwt-betterauth-sign-in)
  - [Two-Factor Authentication & Step-Up](#two-factor-authentication--step-up)
  - [Multi-Provider Auth (AuthProvider)](#multi-provider-auth-authprovider)
  - [Token Authentication](#token-authentication)
  - [User Impersonation](#user-impersonation)
  - [Roadmap](#roadmap)
- [Authorization & Permissions](#authorization--permissions)
- [Multi-Tenancy](#multi-tenancy)
- [Projects, Settings, Tags & Integrations](#projects-settings-tags--integrations)
- [Database & ORM](#database--orm)
- [Admin Operations](#admin-operations)
- [Background Jobs & Cron](#background-jobs--cron)
- [Webhooks](#webhooks)
- [Real-Time Communication](#real-time-communication)
- [Email System](#email-system)
- [Encryption & Security](#encryption--security)
  - [Field-Level Encryption Engine](#field-level-encryption-engine)
  - [General Security](#general-security)
- [User Management](#user-management)
- [Inquiry System](#inquiry-system)
- [Flows](#flows)
- [Contact System](#contact-system)
- [Customer Management](#customer-management)
- [Segments](#segments)
- [Artifacts and Files](#artifacts-and-files)
- [Frontend Apps](#frontend-apps)
- [Frontend Architecture](#frontend-architecture)
- [UI Components](#ui-components)
  - [Done (Primitives)](#done-primitives)
  - [In Progress](#in-progress)
- [Frontend Hooks](#frontend-hooks)
- [Developer Experience](#developer-experience)
  - [Development Workflow](#development-workflow)
  - [Testing & Quality](#testing--quality)
  - [Type Safety & Code Generation](#type-safety--code-generation)
  - [Linting & Formatting](#linting--formatting)
  - [Boilerplate Reduction](#boilerplate-reduction)
- [Infrastructure & DevOps](#infrastructure--devops)
  - [Logging & Observability](#logging--observability)
  - [Environment & Secrets](#environment--secrets)
  - [Caching & Performance](#caching--performance)
  - [Database Operations](#database-operations)
  - [Coming Soon](#coming-soon)
- [Architectural Patterns](#architectural-patterns)
- [Coming Soon (Ticketed Roadmap)](#coming-soon-ticketed-roadmap)
- [Tech Stack](#tech-stack)
- [🎯 Unique Selling Points](#unique-selling-points)

<!-- toc:end -->

Comprehensive SaaS starter template with multi-tenancy, ReBAC permissions, and modern TypeScript stack.

**Roadmap reviewed:** 2026-12-28

## How to Read This

- **✅ Complete** - Feature is implemented and tested
- **🟡 In Progress** - Actively being developed, partial implementation exists
- **🟣 Coming Soon** - Planned work with tickets (see the [ticketed roadmap](#coming-soon-ticketed-roadmap))

**Looking for something specific?** Use browser search (Cmd+F / Ctrl+F) to find features by keyword. For a side-by-side comparison against managed services and open-source alternatives, see [COMPARISONS.md](./COMPARISONS.md).

---

## Core Platform

- ✅ **Monorepo Architecture** - Applications (`api`, `web`, `admin`, `superadmin`) and shared packages (`db`, `permissions`, `shared`, `sdk`, `ui`, `email`) with workspace-level scripts for build, typecheck, lint, and test across all packages simultaneously
- ✅ **Bun Runtime** - Bun (`1.4.4`, pinned in `.bun-version`) as runtime and package manager. Native `--hot` flag for sub-100ms API reloads. Faster installs, faster test runs, faster builds than Node/npm
- ✅ **Turborepo Orchestration** - Task graph with caching: unchanged packages skip work. `turbo watch local` runs all apps; `turbo watch local#api` filters to one. Cross-package hot reload — change shared UI package, all consuming apps reload instantly
- ✅ **Workspace Tooling** - Single `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run check` at root runs across all packages. Task dependencies ensure build order (`db` → `shared` → `permissions`/`sdk`/`email` → `ui` → apps)
- ✅ **Multi-Environment Setup** - Three environments: `pr` (ephemeral per PR), `staging`, `prod`. Each has isolated Infisical project, database, and Redis. PR environments auto-cleaned on merge
- ✅ **Environment Composition** - `with-env.sh` injects secrets at runtime: `bun run with prod api turbo watch local#api` runs local code against production secrets. No committed `.env` files
- ✅ **Docker Compose** - PostgreSQL 18 (alpine), Redis 7 (alpine), and MinIO (S3-compatible object storage) for local dev. Persistent volumes, health checks, auto-restart. Bun servers run natively via Turborepo, not containerized
- ✅ **TypeScript Strict Mode** - `strict: true` + additional checks across all packages. `any` avoided in application code (rare casts only at framework/type boundaries), enforced null checks, proper error handling. Catches entire classes of bugs at compile time
- 🟡 **Init Script** - Interactive React Ink TUI (`bun run init`) and non-interactive CLI (`bun run init:agent`) for project setup (rename, secrets, cloud provisioning): Infisical, PlanetScale or Railway Postgres, Railway (API, worker, Redis, buckets), Vercel or Cloudflare Pages, Resend, Bouncer, monitoring, and launch baseline (`bun run db:baseline`). Other providers, DNS, and GitHub Actions remain open. [Direction](docs/claude/INIT_SCRIPT_PATTERNS.md#direction-pre-launch--launched-in-progress)

---

## API Architecture & Routing

**Modern RESTful API with GraphQL-style querying** - Built on Hono with full OpenAPI 3.1 spec generation, type-safe routing, and pseudo-GraphQL filtering that gives you the flexibility of GraphQL queries without the complexity. Every endpoint is documented, validated, and generates type-safe client code automatically.

- ✅ **File-Based Route Auto-Registration** - Drop route file in `routes/` and matching controller in `controllers/` - automatically registered on startup. `autoRegisterRoutes()` scans module directory, imports route+controller pairs, and registers them with router. No manual imports needed. Prefix-based filtering separates admin routes from public routes. Static paths register before parameterized ones; a route mounted by hand first (for ordering) is skipped, never registered twice. Similar to Next.js/TanStack file-based routing but for backend APIs

- ✅ **Route Templates** - Pre-built route creators (`readRoute`, `createRoute`, `updateRoute`, `deleteRoute`, `actionRoute`) that generate consistent OpenAPI 3.1 definitions with proper schemas, declared permissions, credential restrictions (`forbid: { tokens, jwt, spoof, batch }`), error handling, and type safety. One file per endpoint for clean organization. [Learn more: API_ROUTES.md](docs/claude/API_ROUTES.md)

- ✅ **makeController()** - Controller factory that generates type-safe responder functions based on route's declared responses. Automatically validates response data against OpenAPI schema before sending (catches bugs where controller returns wrong shape). Provides clean API: `respond.ok(data, metadata?)`, `respond.created(data, location?)`, `respond.noContent()`. Responders only available if route declares that status code - TypeScript prevents `respond.created()` if route only has 200 response

- ✅ **makeError()** - Error factory that creates throwable HTTPException with standardized error body `{ error, message, guidance, fieldErrors?, requestId }`. Uses HTTP_ERROR_MAP for default messages and user-friendly guidance per status code. Supports field-level validation errors for form integration. Includes requestId for log correlation. One function replaces dozens of manual error constructions

- ✅ **Pseudo-GraphQL Filtering** - Bracket-notation query syntax (`?searchFields[email][contains]=@example.com`, relation traversal, same-model `[@]` field references, JSON filters, and comparison operators) validated against declared searchable fields and a single `fieldFilterCapability` map. URL-native and cacheable without GraphQL complexity.

- ✅ **Pagination System** - Cursor-based and offset-based pagination with full metadata (total count, hasMore, nextCursor). Includes `paginate()` utility that handles all the math - just pass your query and page size. Route templates have built-in pagination support with standardized query params. Response includes pagination metadata so clients can build "Load More" or page navigation without guessing.

- ✅ **Standardized Response Shape** - Route templates enforce consistent structure: `{ data, pagination, error? }`. Every endpoint returns the same shape automatically, so your frontend handles all API responses with the same code and TypeScript knows exactly what to expect. Errors include guidance text to help users fix issues. No manual response formatting needed.

- ✅ **Resource Context Middleware** - Routes with `:id` params auto-load the resource into request context using `contextResource()`. Supports custom lookup queries (find by email, slug, etc.) and Prisma `include` options per route. No more fetching the same record in middleware and controller. Handles 404s automatically if resource doesn't exist.

- ✅ **Request Context Scoping** - Every request gets isolated context (AppEnv) containing db client, authenticated user, current org/space, and permissions. Context flows through all middleware and controllers without manual passing. Prevents cross-tenant data leaks since context is scoped per-request.

- ✅ **Batch API** - Execute multiple operations in a single HTTP request with 4 execution strategies: **transactionAll** (atomic all-or-nothing), **transactionPerRound** (each round atomic, earlier rounds stay committed), **allowFailures** (continue on errors, best for bulk operations), and **failOnRound** (stop after first failing round). Use `<<roundIndex.requestIndex.path>>` interpolation to reference previous results (create user, then create org membership using `<<0.0.body.data.id>>`). Enables complex multi-step workflows in a single round-trip. [Learn more: BATCH.md](docs/claude/BATCH.md)

- ✅ **OpenAPI 3.1 Spec Generation** - Full OpenAPI 3.1 specifications auto-generated from route definitions. Interactive Scalar UI documentation at `/docs` with request/response examples, type information, and "Try It" functionality. Spec includes all schemas, authentication, error responses, and examples.

- ✅ **Type-Safe SDK Generation** - TypeScript client SDK auto-generated from OpenAPI spec with full type inference. Every endpoint becomes a typed function with request/response types, eliminating manual API client code. Includes TanStack Query hooks and query keys for seamless React integration.

- ✅ **Unified Error Contract** - All errors follow the same shape: `{ error, message, guidance, fieldErrors?, requestId }`. Zod validation errors auto-map to `fieldErrors` for form integration. Request ID ties frontend errors to backend logs for debugging. Guidance field helps users fix common mistakes.

- ✅ **Modules Constant** - Type-safe model name registry prevents typos in route definitions. Use `Modules.organization` instead of `'organizations'` string to catch errors at compile time.

- ✅ **Delete-Impact Previews** - Generalized `deleteImpact` endpoints (`GET /api/v1/{project,segment,artifact,integration}/{id}/deleteImpact`) preview cascading deletions and downstream degraded rules before a destructive write.

---

## Authentication

### Person JWT (BetterAuth sign-in)

- ✅ **BetterAuth Sign-in** - BetterAuth ^1.7 runs email/password, email verification and OAuth. Its session exists only for the sign-in handshake (10 minutes at most, in Redis); `jwtHandoffPlugin` swaps it for a JWT before the response leaves the API and deletes it
- ✅ **Person JWT** - Sign-in answers with `{ token, expiresAt, user }`: an ES256 JWT (`sub` = user, `iss` = `aud` = `API_URL`, 30 days). The SPAs store it in localStorage and send it as `Authorization: Bearer <jwt>`. `jwtAuthMiddleware` verifies it from its signature; no session lookup. Details: [AUTH.md](docs/claude/AUTH.md#user-jwt)
- ✅ **Email/Password Auth** - Password hashing via BetterAuth. Email verification is required before sign-in
- ✅ **OAuth Flow → JWT** - The provider redirects to the API, which appends a single-use one-time token to `/auth/callback#ott=…` (fragment, never logged). The callback page exchanges it for the JWT. Neither the JWT nor a session token appears in a URL
- ✅ **Signing Keys** - BetterAuth `jwt()` plugin keys, rotated every 90 days with a 30-day grace, published at `/api/auth/jwks`. Private keys are encrypted by the template field encryption (`jwks.privateKey`) and rotated by the same job as every other secret
- ✅ **One Verification Path** - `verifyIssuerJwt` trusts this API's own keys and, when `AUTH_ISSUER` / `AUTH_JWKS_URL` / `AUTH_AUDIENCE` are set, one external issuer, so a JWT from a hub that issues for several apps works the same way
- ✅ **Revocation** - Every person JWT carries the user's `jwtVersion` as `ver`; incrementing it refuses every JWT signed before, with no extra lookup (the user row is already loaded): `rotateUserJwts` from `POST /api/v1/me/rotateJwts`, the superadmin `POST /api/admin/user/:id/rotateJwts`, account deletion and password reset. `jwtVersion` is never returned in a response. Signing out of one browser drops the JWT there. Revocation is the control, not short expiry, so there is no refresh token
- ✅ **No Session Endpoints** - Every BetterAuth endpoint that acts on a live session (`/get-session`, `/sign-out`, `/token`, `/change-password`, …) is disabled (404)
- ✅ **OAuth Social Providers** - Google wired via BetterAuth social plugin (callback handling, token issuance). Microsoft/GitHub are scaffolded in `platformProviders` but not yet configured in the BetterAuth client — adding them is config, not code
- ✅ **BetterAuth Models** - Verification (email verification tokens), Account (OAuth provider linkage) and Jwks (signing keys) models in Prisma. `Session` is BetterAuth's schema and holds no rows: handshake sessions live in Redis

### Two-Factor Authentication & Step-Up

- ✅ **TOTP & Passkeys** - Authenticator-app TOTP (`TwoFactor`, encrypted via `TWO_FACTOR_SECRET` keyring, Redis replay guard), WebAuthn passkeys (`Passkey` + `@simplewebauthn/browser`), and async `scrypt` backup codes.
- ✅ **Stateless 2FA Verification & Step-Up** - Verified person JWTs carry `twoFactorVerifiedAt`. `requireTwoFactorSessionMiddleware` gates pre-2FA sessions (with optional global enforcement via `REQUIRE_TWO_FACTOR`); `requireRecentTwoFactorMiddleware` / `assertRecentTwoFactor` enforce a 15-minute step-up window on sensitive actions.
- ✅ **Credential Restrictions (`forbid`)** - Routes can declare `forbid: { tokens, jwt, spoof, batch }` (published as OpenAPI `x-forbid-*` extensions and verified by tests) to keep sensitive endpoints off API tokens, spoofing, or batch replay.
- ✅ **Standalone 2FA UI** - Shared `TwoFactorPage` (flow-aware redirects and `reverify` mode), `TwoFactorVerifyForm`, and `TwoFactorSecurityCard`.

### Multi-Provider Auth (AuthProvider)

- ✅ **AuthProvider Model** - Organizations configure their own OAuth/SAML providers (client ID, encrypted secret, callback URL, scopes). Users authenticate via the org's configured provider
- ✅ **Platform Providers** - Providers marked `platformDefault: true` are available to all organizations. Enables centrally-managed SSO configs without per-org setup
- ✅ **Encrypted Secrets** - OAuth client secrets stored with AES-256-GCM encryption at rest. Key rotation via version tracking. Secret never returned in API responses
- ✅ **Full CRUD API** - Create, read, update, delete auth providers via API. Admin routes for platform providers, organization routes for org-specific configs

### Token Authentication

- ✅ **Bearer Token Auth** - `Authorization: Bearer <key>` header for API access. SHA-256 hashed at rest. 10-minute Redis cache for frequently-used tokens avoids DB lookup per request
- ✅ **URL Token Fallback** - `?token=<key>` query param for contexts that can't set headers (email links, downloads). Same validation pipeline as Bearer tokens. API tokens only; a person JWT is never read from a URL
- ✅ **Hierarchical Token Scopes** - Tokens scoped to User (cross-org), Organization (all spaces in org), or Space (single space only). Scope determines which resources the token can access
- ✅ **Personal Access Tokens** - Users create named tokens with optional expiry dates. Token value shown once at creation, only hash stored. `lastUsedAt` is touched on token-cache misses only (about every 10 minutes per token), keeping a write off every request
- ✅ **Token CRUD** - Full lifecycle management. List tokens (with last-used metadata), create with name+expiry, delete by ID. Tokens scoped to the owning User/Org/Space

### User Impersonation

- ✅ **Superadmin Spoofing** - Superadmins send `x-spoof-user-email` header to impersonate any user. Middleware resolves the target user and swaps auth context. Full access to impersonated user's orgs and permissions
- ✅ **Spoof Response Headers** - API responds with `x-spoofing-user-email` (impersonator), `x-spoofed-user-email` and `x-spoofed-user-id` (target) for auditability. Frontend reads these to show the spoof badge
- ✅ **Spoof Badge UI** - Yellow banner in AppShell when spoofing is active. Shows impersonated user's email and "Clear Spoof" button that removes the header and refreshes

### Roadmap

- 🟡 **Account Linking** - BetterAuth's link-social endpoint needs a session, so it is disabled; a JWT-authenticated route for linking additional OAuth providers is not built yet
- 🟣 **SAML/SSO** (ticket AUTH-001) - Schema and encryption infrastructure ready. Awaiting BetterAuth SAML plugin maturity for production-ready SAML 2.0 support

---

## Authorization & Permissions

**Full RBAC/ABAC/ReBAC Authorization** - Comprehensive permission system supporting Role-Based (RBAC), Attribute-Based (ABAC), and Relationship-Based (ReBAC) access control powered by [`@inixiative/permissions`](https://github.com/inixiative/permissions), with conditions in json-rules. This unified system lets you define permissions using simple roles, complex attribute-based rules, or relationship graphs - all within the same framework. JSON-Rules integration enables dynamic permission logic without code deployment.

- ✅ **Multi-Level RBAC** - Roles at platform (superadmin, user), organization and space (owner, admin, member, viewer), each mapping to one standard action (own, manage, operate, read)

- ✅ **Attribute-Based Control (ABAC)** - Conditions in json-rules over the record and the acting user or token, nested freely with `any` and `all`, inside the same rules as role and relation checks

- ✅ **Relationship-Based Control (ReBAC)** - Relation walks over your own rows through the schema (member row, organization, space), with no separate tuple store to sync

- ✅ **Entitlements** - An owner hands on an action on a resource from an anchor, narrowed by a `where`. Every check asks the grantor again, so demoting anyone up the chain stops what they handed on at the next request. Each entitlement is a row of one `Entitlement` table (anchor as source, holder as target), so "who holds what on this record?" is a query and every grant and revocation is audited on its own

- ✅ **Delegates** - Tokens and integrations act for their owner: `full` (the owner whole, in sync), a role (the owner capped at that role) or entitlements. Setting `full` takes the person-only `delegateFull` action on the owner

- ✅ **Tenant-Authored Record Rules** - A record can carry its own rule for an action (`Contact` for `read` today), validated before it is saved and ORed with the schema, so it can only widen access

- ✅ **JSON-Rules Integration** - Define permission logic declaratively using @inixiative/json-rules without code deployment. Evaluate complex conditions, combine multiple rules, and update permission logic dynamically

- ✅ **Hierarchical Inheritance** - An organization's owners own its spaces. Other organization roles reach a space only through a space member row

- ✅ **Declared Route Permissions** - Every route declares `permission`, `submodelPermission`, `authenticated`, `public`, `selfAuthorized` (typed against categorized `modules/selfAuthorizedRoutes/`), `admin`, or `internal` in its route config; the route template runs the check, OpenAPI publishes the declaration (`x-permission`, `x-submodel-permission`, `x-authenticated`, `x-public`, `x-self-authorized`), a test over the mounted spec enforces coverage, and a CI rule forbids installing a permission or authentication check by hand

- ✅ **Superadmin Bypass** - Platform superadmins bypass all permission checks for support scenarios while maintaining audit trails

- ✅ **Context Scoping** - Permission checks automatically scoped to current organization and space contexts. Prevents cross-tenant permission leaks

- ✅ **State-Machine Transitions** - Declarative transition rules in `packages/permissions/src/transitions/` (`@inixiative/transitions`, checked via `assertTransition`) combine current-state, next-state, and permission action checks on lifecycle writes (file versions, integration resources, member roles)

- ✅ **Permission-Filtered List Queries** - `admittedRecordsWhere` compiles `@inixiative/permissions` reflection into Prisma `where` predicates (`@inixiative/json-rules` `toPrisma`) so list endpoints filter to authorized rows in the database

- ✅ **Per-Request Isolation** - Fresh `@inixiative/permissions` client instance per request ensures complete isolation between concurrent requests

- ✅ **Redis Caching** - The rows a check loads are cached in Redis (one hour) and cleared on every write, so a check stays in-process and current

- 🟣 Visual permissions builder UX (ticket FEAT-008, depends on INFRA-002)

[Learn more: PERMISSIONS.md](docs/claude/PERMISSIONS.md)

---

## Multi-Tenancy

**Four-Context Architecture** - User, Organization, Space, and Public contexts with seamless switching, hierarchical permissions, and complete data isolation. Each context has its own navigation, routes, and permissions while sharing a unified state management system.

- ✅ **Organizations** - Top-level tenant containers with full CRUD, settings, custom auth providers, and organization-scoped tokens. Complete data isolation ensures one org cannot access another's data

- ✅ **Organization Memberships & Invitations** - `OrganizationUser` join table with roles (owner, admin, member), role transitions, and email-based invitations driven through the `Inquiry` system (`OrganizationSentInvitationsPage`, `UserReceivedInvitationsPage`)

- ✅ **Spaces** - Flexible sub-containers within organizations for projects, teams, or workspaces. Full CRUD operations with data isolation from other spaces in the same org

- ✅ **Space Memberships** - SpaceUser join table requiring org membership first. Space access is always a subset of org access - can't be in a space without being in its parent org

- ✅ **Hierarchical Tokens** - Tokens scoped to User (cross-org access), Organization (all spaces in org), or Space (single space only). Token scope determines accessible resources

- ✅ **Context Switching** - Frontend seamlessly switches between User, Organization, Space, and Public contexts. Each context has appropriate navigation, routes, and data access

- ✅ **URL State Sync** - Current context tracked in URL params (`?org=orgId`, `?space=spaceId`). Enables shareable links that preserve context and proper back/forward navigation

- ✅ **Context-Aware Navigation** - Navigation menus automatically show/hide items based on current context and user permissions. Organization menu only shows in org context, space menu only in space context

- ✅ **State Management** - Frontend store tracks current user, active organization, active space, and public state. All components access context through centralized store

[Learn more: FRONTEND.md](docs/claude/FRONTEND.md) | [APPS.md](docs/claude/APPS.md)

---

## Projects, Settings, Tags & Integrations

- ✅ **Projects** - Owner-scoped projects with split `ReadAccess` (`public | tenant | private`) and `OperateAccess` (`tenant | private`), ReBAC list filtering, project integrations, and shared `ProjectsPage` / `ProjectDetailPage` UI.
- ✅ **Settings** - Typed attribute trees per resource model (`Setting` + `SETTING_TREES`), parent-scoped Redis-cached reads, batch `PATCH`, schema-driven validation (`AttributeValidationError`), and shared `SettingsPage` UI.
- ✅ **Tags** - `TagCategory`, `Tag`, and polymorphic `TagAttachment` models with owner-scoped uniqueness and email/segment rule integration.
- ✅ **Integrations & Integration Families** - Provider catalog validated against `@inixiative/integrations`, `IntegrationFamily` groupings, `Integration`, `IntegrationResource`, `IntegrationRecord`, `ProjectIntegration`, `ProjectIntegrationResource` (with `isIdentity` uniqueness), `INTEGRATION_ONE_PER` revival, and shared `IntegrationsPage` / `IntegrationFamiliesPage` UI.

---

## Database & ORM

**Prisma 7 with Advanced Patterns** - Latest Prisma ORM with PostgreSQL 18, featuring mutation hooks, post-transaction queues, robust false polymorphism, and split schema architecture. Built for type safety, testability, and maintainability.

- ✅ **Automatic Transaction Merging** - Database client uses AsyncLocalStorage and Proxy pattern to auto-merge nested transactions. Call `db.txn()` anywhere and it merges into parent transaction if one exists, or creates new one if not. Eliminates manual transaction passing through call stacks. All mutations automatically wrapped in transactions via Prisma extension

- ✅ **Transaction-Aware Hooks** - Mutation lifecycle hooks (beforeCreate, afterUpdate, etc.) execute inside the transaction automatically via Prisma client extension. If transaction rolls back, hook side effects never happened. Hooks can access previous record state for updates/deletes. Extension wraps all mutations (create, update, delete, upsert) with automatic transaction + hook execution. Blocks unsafe operations (createMany, updateMany) that skip hooks

- ✅ **Post-Commit Callbacks** - `db.onCommit(fn)` registers callbacks that execute AFTER transaction commits successfully. Critical for webhooks, external API calls, and job enqueueing - ensures external systems only notified after database changes are permanent. Callbacks run with concurrency limits and performance tracking

[Learn more: HOOKS.md](docs/claude/HOOKS.md)

- ✅ **Post-Transaction Queue** - Jobs enqueued during transaction but only executed after successful commit. Ensures webhooks and external notifications don't fire for rolled-back changes. Critical for maintaining consistency between database state and external systems

- ✅ **Robust False Polymorphism** - Pattern for polymorphic relationships without database-level polymorphism. Models like Token (user/organization/space scoped) and CustomerRelationship (references different customer types) use explicit foreign keys with validation. More type-safe and performant than traditional polymorphic associations. [Learn more: DATABASE.md](docs/claude/DATABASE.md)

- ✅ **Soft-Delete Scoping & Topological Cascades** - `softDeleteScopeExtension` automatically filters soft-deleted rows across reads, nested includes, and optional to-one relations; only `db.withDeleted` exposes tombstoned rows. `softDeleteCascade` drives deletes and revives from a per-child action matrix (including `HARD_DELETE_ON_TOMBSTONE` and `SINGLETON_ON_REVIVE`), paired with `deleteImpact` previews before destructive deletes.

- ✅ **Split Schema Architecture** - One Prisma file per model in `packages/db/prisma/schema/` for better organization and merge conflict reduction. Schema files dynamically combined during generation, alongside `@inixiative/field-map` (`prismaMap.gen.ts`) and Zod scalar codegen.

- ✅ **Test Factory System** - `create*()` and `build*()` functions generate realistic test data with Faker integration, auto-inferring relationships and blocking impossible polymorphic states at factory time. Override only what matters for your test. [Learn more: TESTING.md](docs/claude/TESTING.md)

- ✅ **Database Utilities** - dump, restore, and clone operations for database management. Clone auto-truncates webhook subscriptions to prevent duplicate deliveries in copied environments

- ✅ **UUID v7 IDs** - Time-sortable UUIDs for chronological ordering without exposing creation timestamps. Better index performance than UUID v4

- ✅ **Request Scoping** - Database client scoped per-request for tracing and logging. All queries tagged with request ID for debugging

- ✅ **DB-Backed Test Isolation** - Tests write real rows through the real client (factories). The db client registers a test tracker in every test process; `cleanupTouchedTables()` empties only the tables a file wrote. Files run one at a time per shard (`--max-concurrency=1`), with Postgres-sharded parallel API runs. [Learn more: TESTING.md](docs/claude/TESTING.md#cleanup)

- ✅ **Zod Schema Generation** - Auto-generated Zod schemas from Prisma models for request/response validation with full type inference

- ✅ **Hydration System** - Automatically load nested relationships recursively with a single function call. Deduplicates requests to prevent N+1 queries. Use `hydrate(db, 'user', record)` to load all relations defined in schema - no manual includes needed

- ✅ **Pass-the-Delegate Pattern** - Type-safe query helpers with full type inference without generics. Write `query.findMany(db.user, { where })` and TypeScript infers `User[]` automatically. Eliminates need for `<User>` generic annotations throughout codebase

- ✅ **Runtime Schema Introspection** - Parse Prisma's runtime data model and inline schema to extract FK mappings, relations, and field metadata at runtime. Enables dynamic hydration, validation, and tooling without hardcoded model knowledge

- ✅ **Advanced Constraints** - Partial unique indexes are declared in the Prisma schema (the `partialIndexes` preview feature: `@@unique([...], where: { ... })`; `CustomerRelationship` keeps one row per customer/provider pair this way). Row checks the schema can't express are json-rules in `RulesRegistry` (`apps/api/src/hooks/rules/registry.ts`), enforced by the `rules` hook on every write, so the rule lives in the mutation lifecycle with the rest of the write guards instead of in hand-written SQL. [Learn more: HOOKS.md](docs/claude/HOOKS.md#rules-registry)

- ✅ **False Polymorphism Registry** - Centralized configuration (`PolymorphismRegistry`) defining polymorphic patterns across models. Single source of truth for constraints, validation hooks, and FK resolution. Supports multi-axis polymorphism (Token owner + model, CustomerRelationship customer + provider)

- ✅ **Model Name Utilities** - Type-safe conversion between model names (`User`) and accessor names (`user`). Guards like `isModelName()` and `isAccessorName()` prevent runtime errors from invalid model references

[Learn more: DATABASE.md](docs/claude/DATABASE.md)

---

## Admin Operations

- ✅ **Cache Clearing** - `POST /admin/cache/clear` flushes Redis caches (permissions, tokens, user lookups) without server restart. Essential for invalidating stale permission caches after role changes
- ✅ **Cron Job CRUD** - Full create/read/update/delete for scheduled jobs. Persist schedule, description, and enabled state. Admin can view all registered crons, their last/next run times, and current status
- ✅ **Manual Cron Triggering** - `POST /admin/cron/:name/trigger` runs any cron immediately regardless of schedule. Critical for one-off executions (key rotation, cache warming) without waiting for next scheduled run
- ✅ **Job Enqueueing** - `POST /api/admin/job` manually enqueues any registered job with custom payload. Useful for reprocessing failed records or triggering background work on demand
- ✅ **Inquiry Oversight** - Admin routes to read and manage all inquiries across organizations. View status, override state transitions, inspect resolution metadata for support scenarios
- ✅ **Webhook Oversight** - Read all webhook subscriptions across organizations. Inspect delivery history via WebhookEvent records (status, response code, error body). Retrigger failed deliveries for integration debugging
- ✅ **Auth Provider Management** - Platform-level auth provider CRUD (Google, Microsoft, GitHub OAuth configs). Providers marked `platformDefault: true` are available to all organizations
- ✅ **Organization Management** - Read all organizations across platform with user counts, settings, and status. Superadmin routes bypass organization permission checks

---

## Background Jobs & Cron

**Redis-Backed Job Queue with Advanced Patterns** - BullMQ powers background job processing with three job constructor patterns for different concurrency needs: basic jobs, singleton jobs (one at a time), and superseding jobs (newer cancels older).

- ✅ **makeJob()** - Basic job constructor providing type-safe handler wrapper. Use for standard async operations (send email, process upload, generate report). Jobs run independently, multiple instances can execute concurrently

- ✅ **makeSingletonJob()** - Ensures only one instance runs at a time across all workers using Redis locks with heartbeat. Prevents duplicate execution of sensitive operations (database migrations, billing runs, encryption key rotation). Keyed per payload with `lockKey`, otherwise per cron row. A busy key skips — collision policy is binary (singleton skips, superseding takes over, nothing parks; the `no-job-parking` CI rule enforces it). Keyed runs are also deduplicated at enqueue (BullMQ `deduplication`), so the skip holds while a staged singleton waits on its children. Lock TTL is 5 minutes with a 1-minute heartbeat; refresh/release are token-fenced and lock loss is reported without cancelling the running handler

- ✅ **makeSupersedingJob()** - Allows newer jobs to cancel/supersede older jobs with same dedupeKey. Long-running jobs poll Redis every 500ms for supersession signal and abort gracefully. Perfect for search indexing, cache warming, or report generation where only latest matters. A superseding job's children honour its superseded mark, at start and on every poll, at any depth

- ✅ **Staged jobs (fan out and wait)** - Every constructor takes `{ stages, finish }` in place of a handler: each stage adds children with `ctx.enqueueChildJob`, the job parks in BullMQ's `waiting-children` (holding no worker slot) until they report, and `finish` runs once after the last stage. The stage index lives on the job, so a resumed run never repeats a stage. Children keep their retries and then count as done (`ignoreDependencyOnFailure`). The `no-hand-rolled-flows` CI rule keeps the flow machinery in the primitive; `apps/api/scripts/jobFlowCheck.ts` proves it against real Redis

- ✅ **Rolling caches** - `makeRollingCache({ name, intervalSeconds, targets, results, compute, channel })` keeps computed values warm on a timer with no invalidation to write. Targets are a model plus its own Prisma `findMany` args; `results` are key functions over one params object, all filled by one `compute` pass per target under one single-flight lock. Reads never compute: `checkCache` reports empty / queued / computing / fresh / stale from a write time stored beside each value, and `fetchRollingCacheAndQueueRefreshWhenMissing` queues the target's leaf on a miss (one enqueue per target however many readers miss, through a queued marker) and returns the channel to wait on. The worker warms every cache on boot. One seeded cron root (`coordinateRollingCaches`, every minute) enqueues a staged singleton branch per due cache, which fans out superseding slow-lane leaves spread over `spreadSeconds`, each under a per-attempt timeout (`rollingCache.leafStuck` when it runs over, `rollingCache.refreshed` with a websocket refetch hint when it lands). Entries outlive every retry; the `rolling-caches-imported-by-worker-barrel` CI rule keeps every definition imported by the worker

- ✅ **BullMQ Integration** - Redis-backed persistent queue with automatic retries (3 attempts, exponential backoff 5s base). Jobs survive server restarts. One `jobs` queue serves registered handlers; `REDIS_BULLMQ_URL` can isolate it from cache Redis (fallback: `REDIS_URL`)

- ✅ **Cron Jobs** - Scheduled recurring tasks registered at startup. CronJob model persists schedule, last run, next run. Admin endpoints for manual triggering, enabling/disabling schedules. A tick never runs its handler: it enqueues the real run (`enqueueCronRun`), so a scheduled run and a manual trigger collide like any two enqueues

- ✅ **Job Handlers** - Type-safe handlers with the queue, the job and an abort signal on `ctx`. Registered handlers include email planning/delivery, webhooks, stale-data cleanup, key rotation and segment reconciliation/sweep. Add new handlers by creating file in `handlers/` directory and exporting from index

- ✅ **Graceful Shutdown** - Worker process closes BullMQ connection cleanly on SIGTERM/SIGINT. In-progress jobs finish before shutdown (with timeout). Prevents job corruption

- ✅ **Admin Routes** - Manual job enqueueing, cron trigger override, job status inspection, queue stats

- ✅ **Overflow Buffer** — `JobOutbox` stores overflowed ad-hoc job intent; batched flushes and a serialized, lock-protected drain meter it back to BullMQ.

- ✅ **Fast/Slow Lanes** — A lane label on every job envelope. Slow work (e.g. a large email fan-out) waits in the same BullMQ queue at the lowest priority, so fast work is always picked first while idle slots still run slow work, and it may fill only its share of the queue's depth budget before spilling to the outbox. Tunable by env knob.

---

## Webhooks

**Event-Driven Integration System** - Notify external systems when data changes. Organizations/spaces subscribe to events, receive RSA-SHA256-signed payloads. Automatic retries, delivery tracking, and async processing via job queue.

- ✅ **Webhook Subscriptions** - Organizations and spaces can subscribe to events (user.created, organization.updated, etc.). Each subscription has URL, events list, and active/inactive status. Payloads are signed with a server-held RSA private key (asymmetric); receivers verify with the published public key. False polymorphism pattern allows User/Organization/Space ownership

- ✅ **Event-Based Triggers** - Database hooks automatically fire webhook deliveries after successful mutations. Hook system ensures webhooks only sent after transaction commits. Events follow pattern: `{resource}.{action}` (user.created, token.deleted)

- ✅ **RSA Signature Verification** - Each webhook includes `x-webhook-signature` header with an RSA-SHA256 signature (base64). Signed with a server-held private key; receivers verify with the public key exposed at `/webhookSubscription/info`. Asymmetric — no shared secret to leak. Signed body includes a unix `timestamp` so receivers can reject replays. Prevents webhook spoofing and tampering

- ✅ **Async Delivery via Jobs** - Webhooks enqueued as BullMQ jobs on the shared `jobs` queue. Never blocks request processing. Transient failures (network, timeout, 5xx, 404, 429) retry automatically (3 attempts, exponential backoff); the circuit breaker counts a retry cycle once. Webhook jobs run outside transaction to avoid timeouts

- ✅ **Delivery Tracking** - WebhookEvent model records every delivery attempt with status (`retrying` while it will be retried, then `success`, `error` or `unreachable`), response code and error message. Superadmins can inspect delivery history and debug integration issues

- ✅ **Automatic Cleanup** - Cron job removes old webhook events (90+ days) to prevent unbounded table growth. Configurable retention period

- ✅ **Superadmin Oversight** - Superadmin routes for viewing all subscriptions across organizations, inspecting delivery failures, manually retriggering failed deliveries

---

## Real-Time Communication

- ✅ **Authenticated WebSockets** — Bun transport with message-based authentication through the HTTP `/me` route; spoof authority follows the same middleware. Credentials are not sent as a token query parameter.
- ✅ **WebSocket Data Streams** — open/snapshot/append/close streams keyed to a read route, declared once as typed shared definitions (`defineStream`: route snapshot schema, zod-validated action payloads, a required `shared`/`perRecipient` audience enforced by test). The route's response authorizes the open and is the snapshot; open streams and channels are re-authorized every 45s and when access changes, and transient failures retry with backoff. App-event handlers emit typed appends (`streamAppendHandoff`) through Redis, serialized per stream; the frontend folds them with exhaustive reducers (`useDataStreamSnapshot`) and side-effect listeners (`useDataStreamMessageListener`) that share one open stream. The only stream, `organizationReadManyContacts`, is scaffolding.
- ✅ **Authorized Query Channels** — `WS_CHANNELS` declares channel families; its keys are the `WSChannelFamily` names. Subscribe probes the corresponding HTTP route; unauthorized, unknown or malformed channels are rejected. Effective identity changes drop previous subscriptions.
- ✅ **Refetch and Recovery** — Mounted live queries subscribe automatically. After reconnect, identity and subscriptions are replayed before recovery invalidation. Hints are not persisted or replayed; delivery is not guaranteed while disconnected.
- ✅ **Redis Pub/Sub** — Channel and user-targeted messages reach connected clients across API instances, with local-only fallback on Redis failure.
- ✅ **App Events** — `emitAppEvents` takes a group of events, captures actor context and defers through `onCommit` inside a transaction; `emitAppEvent` is its one-event call. The group is recorded with one `AppEvent` insert, and `db.parallel(..., { resolution: 'allSettled' })` isolates observation, each event's email/WebSocket handoffs and callbacks. Email delivery runs through jobs.
- 🟣 **Feature Flags** — Not implemented. The existing transport can support flag-query invalidation after evaluation and authority are designed; see FEAT-003.

[APP_EVENTS.md](docs/claude/APP_EVENTS.md) · [WEBSOCKETS.md](docs/claude/WEBSOCKETS.md)

---

## Email System

- ✅ **Templates and Components** — Stored MJML, subjects, locales, reusable nested components, audit-backed versions and owner-tier cascade. Ownership supports default/admin, User, Organization, Space, OrganizationUser and SpaceUser tiers.
- ✅ **Planner and Delivery** — App-event handoffs select a registry template plus bindings. `planEmailDeliveries` resolves sender and recipients, records per-recipient `CommunicationLog` intent and enqueues `deliverEmail`; delivery settles, renders, sends and records the outcome.
- ✅ **Preferences and Verification** — Communication kind, contact acceptance and cached address deliverability participate in delivery. System messages bypass preference opt-out; other kinds must be accepted by the contact.
- ✅ **Owner-Scoped Email Lenses** — Separate sender, recipient, data and system lenses govern tokens, rules, loops, picker options and runtime projection. Recipient data can include scoped tags and segment memberships; foreign data is filtered before interpolation.
- ✅ **Rule References and Degradation** — Save paths maintain `RuleReference` edges; stale or transitively degraded segment references affect rule health. Preflight and render use the same lens vocabulary and reference admission.
- ✅ **Authoring API** — Template/component save, lens and preflight endpoints exist. The complete visual authoring experience remains work in progress.
- 🟣 **Variants and Liveness** — `variant`/`live`, tombstone revival and flag-selected template variants are specified in COMM-014 but are not in the current implementation.

[Learn more: COMMUNICATIONS.md](docs/claude/COMMUNICATIONS.md)

---

## Encryption & Security

### Field-Level Encryption Engine

- ✅ **AES-256-GCM** - Industry-standard authenticated encryption. Each field encrypted independently with a random IV. Authentication tag detects tampering. Per-field version tracking enables targeted key rotation
- ✅ **Registry Pattern** - `ENCRYPTED_MODELS` config declares which model fields are encrypted. Adding a field to the registry is the only step required — hooks, rotation, and validation all auto-discover it
- ✅ **Auto-Discovery Rotation** - `rotateEncryptionKeys` job queries the registry, finds all encrypted models/fields, and re-encrypts any record with a stale key version. One job handles the entire system
- ✅ **Type-Safe Generics** - `encryptField<Model, Key>()` / `decryptField()` enforce that field name is a valid encrypted field for the given model. Typos caught at compile time
- ✅ **AAD (Additional Authenticated Data)** - Ciphertext cryptographically bound to immutable record fields (e.g. record ID). Prevents ciphertext from being transplanted to another record
- ✅ **Idempotent Rotation** - Rotation uses `WHERE version = N` precondition. Safe to run multiple times — only records with the old version get re-encrypted. No double-encryption
- ✅ **Singleton Job Locking** - Redis lock with heartbeat prevents concurrent rotation runs across workers. Lock expires after 5 minutes; heartbeat refreshes every 2 minutes
- ✅ **CI Version Validation** - Pre-deploy check blocks if key version has gaps, downgrades, or mixed versions across environments. Catches misconfiguration before it reaches production
- ✅ **Dual-Key Zero-Downtime Rotation** - During rotation window, both current and previous key versions accepted for decryption. No request fails mid-rotation. Old-version records re-encrypted in background
- ✅ **3 Env Vars Per Keyring** - `ENCRYPTION_KEY_CURRENT`, `ENCRYPTION_KEY_PREVIOUS`, `ENCRYPTION_KEY_VERSION`. Simple, auditable. Rotation = swap current→previous, set new current, bump version
- ✅ **Rotation Job Logs** - Rotation jobs write their progress to the job's log
- ✅ **Full Test Suite** - Coverage for encryption service, helpers, CI validation logic, and environment variable parsing
- ✅ **Encrypted Fields in Production Use** - `AuthProvider` (`secrets`), `Jwks` (`privateKey`), and `TwoFactor` (`totpSecret`) are encrypted at rest via `ENCRYPTED_MODELS` with record-bound AAD and per-keyring rotation.
- 🟣 **KMS-wrapped encryption keys** (ticket FEAT-013) - Data keys wrapped by AWS KMS, every version kept, 30-day deletion window, audited rotation
- 🟣 **Encryption Admin Dashboard** (ticket FEAT-013) - UI for monitoring encrypted field coverage, rotation status, and key health across all models

### General Security

- ✅ **Cookies and Sessions Never Authenticate the API** - BetterAuth's cookies on the API origin are used only inside `/api/auth/*` (OAuth state); `jwtHandoffPlugin` expires the session cookie on every sign-in response. The CI rule `bearer-only-auth` fences cookie and session auth (cookie cache, `credentials: 'include'`, `withCredentials`, `document.cookie`, any `getSession` / `findSession` / session-table read, the BetterAuth `bearer` plugin)
- ✅ **Bearer JWT** - Both email/password and OAuth sign-ins store the person JWT in localStorage and send it as `Authorization: Bearer <jwt>`. No cookie, so CSRF is not a risk, but XSS is (localStorage is JS-accessible); revocation ends a stolen JWT. Trade-off accepted for cross-origin SPAs
- ✅ **SQL Injection Prevention** - Prisma uses parameterized queries exclusively. No string interpolation in queries. Raw SQL escape hatches disabled by convention
- ✅ **XSS Prevention** - React escapes all interpolated values by default. No `dangerouslySetInnerHTML` usage. Content Security Policy headers configurable via Hono middleware
- ✅ **Password Hashing** - scrypt via BetterAuth (`node:crypto`). Passwords never stored or logged in plaintext
- ✅ **Token Hashing** - API tokens stored as SHA-256 hashes. Raw token shown once at creation, never retrievable. Token comparison done on hash
- ✅ **Rate Limiting** - Atomic Redis fixed windows, AND-checked per user / space / organization plus an IP window on `/api/auth/*`; 429 with `Retry-After`, fail-open on a Redis outage. Limits resolve through one seam (`rateLimitMax`) awaiting subscriptions / feature flags (INFRA-027)
- ✅ **Audit Logs** - `AuditLog` model with full actor context (user, spoof user, token, job, inquiry). Automatic hook captures create/update/delete for all models registered in `AUDIT_ENABLED_MODELS`. Soft-delete detection, empty-diff guard, sensitive field redaction, and inquiry lineage via `sourceInquiryId`. A child with no tenant of its own (an entitlement row) is filed under its parent's, and the admin read takes `historyModel` + `historyId` for one record's history with its children's events in the same stream (parent edge registry). Retention job and admin API shipped (FEAT-005 Complete); explorer UI deferred to FEAT-017

---

## User Management

- ✅ **Users** - A user is created by sign-up (BetterAuth) or as an unverified guest when an inquiry targets an unknown email (`findUserOrCreateGuest`). Self-service under `/me`; superadmin routes redact a user and rotate their JWTs (`/api/admin/user/:id/redact`, `/rotateJwts`). No route updates a user yet (see Profile Editing)
- ✅ **Me Endpoint System** - Self-service API under `/me`: read the profile, change password, rotate JWTs, redact (delete) the account; list the caller's organizations, spaces, segment memberships and inquiries received; list and create its tokens, contacts, integrations, inquiries (sent), segments and webhook subscriptions; create flows
- ✅ **Email Verification** - BetterAuth verification flow: send verification email with signed token, verify token on click, mark email as verified. Verification model persists tokens with expiry
- ✅ **Password Reset** - BetterAuth reset flow: request reset email, validate signed token, set new password. Tokens are single-use and expire after 1 hour
- ✅ **User Redaction / GDPR** - Anonymize user PII on account deletion: email → `redacted-{uuid}@redacted.invalid`, name → `Redacted User`, avatar cleared. Preserves record for referential integrity while removing identifying data
- ✅ **User-Scoped Tokens** - Users create personal access tokens for API automation. Tokens inherit user's permissions across all their organizations. Optional expiry, usage tracking via `lastUsedAt`
- 🟡 **Profile Editing** - Profile page renders name and org slug. Editing not yet wired to API mutations; save handler is a placeholder
- 🟡 **User Settings** - Settings pages (notifications, preferences, appearance) exist as route shells; content not yet implemented

---

## Inquiry System

**Standardized Request/Approval/Audit Primitive** - Instead of building ad-hoc handlers for every common org action (invite user, create space, transfer ownership, request access), the Inquiry system provides a unified pattern: create a request, route it for approval, execute the resolution, and log the interaction. Every team reinvents this — having it as a first-class primitive means consistent behavior, audit trails, and extensibility across all org workflows.

- ✅ **Core API** - Full CRUD with state machine (draft → sent → changesRequested → approved/denied/canceled). Resource context middleware loads inquiry with all includes — singleton reads and mutations are single DB round-trips
- ✅ **Resolution Actions** - Approved inquiries execute handler side effects (org membership, space creation, space transfer). Resolution runs in transaction; actor context set before mutations for audit lineage
- ✅ **Polymorphic Ownership** - False polymorphism pattern. Source and target each support User, Organization, Space, or admin. Validated by falsePolymorphism hook
- ✅ **Status Tracking** - Full state machine. `sentAt` set once on first send (historical). `expiresAt` set on send via `computeExpiresAt(type)`, cleared when moved back to draft
- ✅ **Audit Lineage** - `sourceInquiryId` set in actor context during resolution so all side-effect mutations link back to the causal inquiry
- 🟡 **UI and flow completion** (ticket FEAT-001) - Invitation flow, approval UI, and onboarding integrations in progress

---

## Flows

**A short-lived walk through a few in-app pages, checked by the server.** A convenience, not a contract: on any failure, or when the user leaves the flow's pages, the flow is deleted and the user is back on the normal site.

- ✅ **Registry** - `FlowKey` enum + `flowRegistry` in `modules/flow/registry`, one file per flow: a bindings schema and `steps(bindings)`, each step a `to`, an `advance` (`auto` / `confirm`), a `readPath` built with `apiPath(operationId, …)` and a json-rules rule over the response
- ✅ **Resolved at create** - steps are resolved and stored on the row; editing the registry never affects a running flow. Create checks too, so callers just create a flow instead of pre-checking whether it is needed
- ✅ **Rechecked on every read** - from step 0, as the caller, with `fetchAllAsCaller` (batch sub-requests, every page via `fetchAllPages`). Steps can move backward. A failed read deletes the flow (404); a finished one is returned once and deleted
- ✅ **Transient** - `hardDeleteRecordsPastRetention` deletes flows idle for 15 minutes
- ✅ **Client** - only `flowId` in the store (`?flow=` mirrors it like `spoof`), the flow read from the query cache, one `FlowBanner` per app, every mutation rechecks via the `MutationCache`, one `nextFlowStepLink` rule drives the banner and `Modal` close ("Continue" / "Finish"), leaving the flow's pages drops it

[Learn more: FLOWS.md](docs/claude/FLOWS.md)

---

## Contact System

**Unified contact-info entries (phone, email, social handles, …) for any owner.** One model, one set of routes, one validation pipeline — instead of bespoke columns scattered across User/Organization/Space and a different shape per channel. New contact types are added by registering a per-type def, not by changing the schema.

- ✅ **Single Contact Model** - One `Contact` table covers phone, email, website, and 19 social/messaging handles (linkedin, github, twitter, whatsapp, telegram, discord, instagram, facebook, youtube, tiktok, bluesky, threads, reddit, signal, mastodon, line, wechat, viber, skype). False-polymorphic owner: `ownerModel` discriminator + nullable `userId`/`organizationId`/`spaceId`. Per-`(owner, type)` uniqueness on `valueKey` is enforced by three partial `@@unique([<fk>, type, valueKey], where: { <fk>: { not: null } })` — one per owner FK. Same `valueKey` is allowed across different types for one owner (a user can have the same handle for github and twitter); blocked only as a duplicate within the same `(owner, type)`. Partials are required because Postgres treats NULLs as distinct in a composite unique, so a single composite over the polymorphic FKs would let `(User, 'u1', null, null, …)` duplicate. Each partial doubles as a lookup index for that owner.

- ✅ **Per-Type Registry** - `ContactRegistry` in `@template/shared/contact` maps each type to a `ContactTypeDef`: a loose `inputSchema` (accepts pasted URLs, structured input, etc.), a `parseInput` normalizer, a strict `valueSchema` for storage, a `toValueKey` projection (E.164 for phones, jid for whatsapp, `${classifier}:${handle}` for handles), an optional `toUrl` for display, and `subtype` rules (`forbidden`/`optional`/`required`). Adding a new contact type = drop a def file in `defs/`, register it, done — no schema change, no controller change. `GET /api/v1/contact/info` publishes each type's input and stored-value JSON Schema and subtype rule from the same registry

- ✅ **`contactRules` Hook** - Single before-mutation hook validates and normalizes every Contact write across `create`, `createManyAndReturn`, `upsert`, `update`, `updateManyAndReturn`. Looks up the type def, runs subtype rules, parses + canonicalizes `value`, computes `valueKey`. Update paths shadow-merge with `previous` so partial updates validate against the merged record. `position` ordering is handled by the separate `orderedList` hook (below)

- ✅ **Ordered List Hook** - Generic hook system in `apps/api/src/hooks/orderedList/` that auto-manages dense `[1..N]` position columns for any registered model + scope combination. Registry-driven (`packages/db/src/registries/orderedList.ts` maps `model → { field: scopeFields[] }`); covers `create`, `createManyAndReturn`, `update`, `updateManyAndReturn` (deletedAt only — bulk position writes throw), `upsert`, `delete`, `deleteMany`. Soft-deleted rows get distinct negative positions; restoring appends to the live tail. Bulk paths are O(scopes) — single CTE `UPDATE … FROM (VALUES …)` per scope, not per row. The registry composes into `NOOP_FIELDS` so audit/webhooks/generic-noop detection treat ordering-only updates as noise; cascade helpers use `UPDATE … RETURNING *` and the hook queues per-row cache invalidation on commit. Core algorithm in `apps/api/src/lib/prisma/orderedList.ts`

- ✅ **Row-Level Permission Overrides** - Optional `permissionRules: Json?` column lets owners share individual rows (e.g. "make this email readable by anyone"). Stored as `Record<Action, ActionRule>`; `check()` OR's the row rule with the schema rule for that action (additive only — row rules can grant, never restrict). Boundary validation via `buildPermissionRulesSchema(model, pick?)` derives valid action keys from the rebac schema; routes typically only expose `read` for sharing, keeping write actions owner-only

- ✅ **Tenant Permission Rules** - `tenantPermissionRules: Json?` on `User`, `Organization` and `Space` lets a tenant extend the permission schema for every record under it (`{ "db:contact": { "read": true } }`). `tenantRowsAbove` names a record's tenants; `check()` ORs each one's rule with the schema rule (the library's `additionalRules`), so it only widens and cannot add an action. Written by the tenant's owner through `POST .../setTenantPermissionRules`; validated by `tenantPermissionRulesSchema`. A user's rules reach only what no organization or space holds. A lens over the schema (`tenantPermissionRulesLens`) says what a tenant may extend: product records it can hold (contacts and segments by default) and, for an organization, `read` or `operate` on its spaces; never the rest of the permission system's own resources, never `own`

- ✅ **`ownerActions()` Helper** - Spreadable rebac action block for owner-polymorphic models. Each of `own`/`manage`/`operate`/`read` fans out across the configured owner relations (default: user/organization/space) — only the populated FK resolves, the others' rel returns false. `contact: { actions: ownerActions() }` is the entire schema entry

- ✅ **`partyActions()` Helper** - The same action block for a record between several equal parties (`CustomerRelationship`): whoever may act for any one party may act on the record

- ✅ **Endpoints** - `GET /contact/:id`, `PATCH /contact/:id`, `DELETE /contact/:id`, `GET /admin/contacts`, plus owner-scoped create/list under `POST/GET /me/contacts`, `POST/GET /organization/:id/contacts`, `POST/GET /space/:id/contacts`. Owner FKs are stripped from request bodies via `sanitizeKeys` and re-injected from auth context — clients can't transfer rows across owners

- ✅ **Test Coverage** - `contactCrud.test.ts` covers per-owner uniqueness (two users can claim the same handle), `permissionRules` granting cross-user read, and rejection of permissionRules for non-overridable actions. `packages/permissions/src/rebac/check.test.ts` proves a row's rule opens only the action it names, so writes stay owner-gated. `hooks/contactRules/hook.test.ts` covers validation and per-type input normalization. The orderedList hook is tested across `hooks/orderedList/tests/{create,delete,restore,update,invariants}.test.ts` covering single + bulk, soft-delete / restore / hard-delete, multi-scope isolation, density invariants, and the bulk-position-write throw

[Learn more: DATABASE.md](docs/claude/DATABASE.md) | [HOOKS.md](docs/claude/HOOKS.md) | [PERMISSIONS.md](docs/claude/PERMISSIONS.md#row-level-overrides)

---

## Customer Management

- ✅ `CustomerRelationship` models a customer/provider pair, with User, Organization and Space branches on both axes. Segments operate on these relationships.
- ✅ Both sides are listed for the signed-in user, an organization and a space: `/customers` (who they provide for) and `/providers` (whose customer they are), under `/me`, `/organization/:id` and `/space/:id`. Search covers names and emails, and a space's organization. `GET /customerRelationship/:id` reads one relationship with both parties, for whoever may read either of them.
- ✅ `CustomerRelationshipSelect` finds a customer or provider in any form, one or several at a time ([COMPONENTS.md](docs/claude/FRONTEND/COMPONENTS.md#customerrelationshipselect)).
- 🟡 The API can read a relationship. Creating one through the app is still a [proposal](./tickets/FEAT-039-members-as-customer-relationship-parties.md). An open question is when a purchase or signup counts as consent to start the relationship.

---

## Segments

- ✅ **Provider-Owned Audiences** — Named sets of `CustomerRelationship` rows owned by a User, Organization or Space. Every segment has a lens-validated rule.
- ✅ **Static and Dynamic Membership** — Set-based segment reconciliation plus customer-side dynamic evaluation, driven by business events and backed by a nightly reconcile of every healthy dynamic segment. Segment-of-segment rules run in dependency order.
- ✅ **Members Set by Hand** — An owner can always include or always exclude a customer, whatever the rule says, and hand them back to it.
- ✅ **Reference Health** — RuleReference edges, cycle/ownership checks and transitive degradation. Owner reads include `ruleIssues`; membership reads hide the rule. Degraded segments retain their existing members and are skipped by continuous reconciliation.
- ✅ **API and Reach Preview** — Owner-scoped create/list and reach estimation, segment read/update/delete and member lists, plus customer-facing membership lists.
- ✅ **Nested Navigation** — Segments → Owned and Memberships in user, organization and space contexts. Each page enables only its own query; `/segments` defaults to Owned.
- 🟡 **Remaining Work** — Segment rule editor and member page, production emitters for five registered reconciliation events, and narrower change-driven evaluation. Feature flags remain unimplemented.

[Learn more: SEGMENTS.md](docs/claude/SEGMENTS.md)

---

## Artifacts and Files

- ✅ **One Node, Many Kinds** — `Artifact` (`root`, `file`, `folder`, fork kinds) with a code catalog of kinds; every owner gets an eager `root` container (`ownerRootArtifact` hook), and an artifact may sit in many containers (`ArtifactPlacement`).
- ✅ **Access on Placements, Grants on Artifacts** — `ArtifactPlacement.readAccess` (`inherit | private | tenant | public`) and `operateAccess` (`inherit | private | tenant`, root rejects `inherit`, `User` rejects `tenant`) control access per placement and materialize `Artifact.effectiveReadAccess` / `effectiveOperateAccess` across same-owner placements. Explicit grants (`ArtifactPermission`) stay on `Artifact`, reach users, orgs, spaces, members and customers with expiry, and cap roles by membership and token.
- ✅ **Placements** — containers and objects; same-owner and cross-owner placements (private bookmarks vs public/tenant reshares at root or in folders); deleting a container or removing a last same-owner placement reparents owned items to the owner's `root` via DB hook; loop and depth refusal under the owner's `containers` lock; `GET /artifact/:id` returns the 1-step neighborhood with exact Prisma relation names filtered to what the caller can access.
- ✅ **Ownership Transfer** — the `transferArtifact` Inquiry, with a tracking pointer or a copy for the sender.
- ✅ **Deleting and Governance** — deleting a container keeps its contents (marked `exclusive` on `artifactPlacementsAsContainer[].artifact`, deleted through batch); deleting needs `own`; grants are soft-deleted and placements are hard-deleted (`HARD_DELETE_ON_TOMBSTONE`), both audited; org-user content is reachable by org owners, not admins.
- ✅ **File Storage & Versioning** — S3 presigned POST upload (`POST /v1/artifact/{id}/fileVersions`, optional `description`) with copy-then-verify immutable confirm (`POST /v1/fileVersion/{id}/confirm`), `FileVersion` transitions (`assertTransition`), key-reuse reverts (`POST /v1/fileVersion/{id}/revert`) and immediately active refcounted copies, inline active `fileVersions` on `GET /v1/artifact/{id}`, `artifactMinimumReadableVersion` enforcement across reads/writes/grants/placements, and short-lived presigned GET downloads (`GET /v1/artifact/{id}/download` for latest and `GET /v1/fileVersion/{id}/download` for a specific version) for both private and anonymous `public` callers (`FEAT-029`).
- ✅ **Resource Bindings (Pass 1)** — `ResourceBinding` layer driven by a single binding type registry binds artifacts to business records (`#378`).
- 🟡 **Remaining Work** — copy-on-revoke & `FileVersion` orphan sweeper (`FEAT-030`), artifact webhooks (`FEAT-031`), file browser UI (`FEAT-032`), Cloudflare CDN public serving (`INFRA-010`).

[Learn more: ARTIFACTS.md](docs/claude/ARTIFACTS.md)

---

## Frontend Apps

**Three TanStack Router SPAs (`web`, `admin`, `superadmin`) sharing `@template/ui`, `@template/sdk`, and the Zustand store.**

- ✅ **App scaffolding** - All three apps (`web`, `admin`, `superadmin`) share routing, auth, layouts, and permission-filtered navigation (`superadmin` locked via `<AppShell lockedContext>`)
- ✅ **Auth & Security Flows** - Login, signup, OAuth callback, forgot/reset password, and two-factor verification (TOTP, backup codes, passkeys) wired across apps
- ✅ **Shared Operational Pages** - Organizations, spaces, members, invitations, projects, integrations & integration families, settings, tokens, webhooks, inquiries, segments, and email templates/components/logs built in `packages/ui/src/pages/`
- 🟡 **Active Polish** - Visual email builder, segment rule editor, file browser UI, and remaining app-specific dashboard/profile views continue under active development

---

## Frontend Architecture

**Modern React Stack with Type Safety** - React 19 + TypeScript 6, TanStack Router v1 for file-based routing, TanStack Query v5 for server state, Zustand for client state. Vite 8 for lightning-fast builds, Tailwind CSS 4 for styling.

- ✅ React 19 + TypeScript 6
- ✅ **File-Based Routing** - TanStack Router scans `app/routes/` directory and generates type-safe route tree. Routes colocated with page components. Nested layouts via `__root.tsx` and `_authenticated.tsx`. Automatic code splitting per route for optimal bundle sizes

- ✅ **Declarative Navigation System** - Navigation config files organized by context (user/org/space/public) and feature (dashboard/settings/communications). Each nav item declares path, label, icon, and required permissions. Menu items automatically filtered based on user permissions and current context. Config reusable across web/admin/superadmin apps with context-specific overrides

- ✅ **Context-Aware Routing** - Routes automatically include current context params (`?org=`, `?space=`). Navigate to organization settings and URL becomes `/settings?org=orgId`. Switch organizations and all links update automatically. `tenantContextToPermissionCheckTarget()` generates params for any route based on current state

- ✅ **Zustand State Management** - Modular store slices manage distinct concerns: **auth** (user/JWT/spoof), **tenant** (org/space context), **permissions** (`@inixiative/permissions` client cache), **navigation** (breadcrumbs/menu/flow state), **ui** (theme/modals/toasts), **editors** (typed editor registry reconciling in-flight saves with secret guard), and **queryClientAndWebsocket** (TanStack Query client, error guidance routing, and WebSocket lifecycle). Slice factories enable isolated testing without circular dependencies

- ✅ **Server State Caching** - TanStack Query v5 handles API response caching with smart invalidation. Auto-refetch on window focus, configurable stale times, request deduplication. Optimistic updates with automatic rollback on error maintain UI consistency

- ✅ **API Client Wrappers** - `apiQuery()` for GET requests unwraps nested `data.data` for clean usage. `apiMutation()` for mutations returns full response enabling optimistic update patterns. Both handle auth headers (JWT/token) and spoof headers (`x-spoof-user-email`) automatically

- ✅ **Batched Queries** - `apiBatchQuery()` builds a read's batch path, query key and fallback fetch from one generated SDK function; `usePrefetchBatchQueries()` prefetches a page's reads as one `POST /api/v1/batch/execute`, each keeping its own cache entry, invalidation and fallback. Master-data `/info` catalogs load this way on sign-in. [Learn more: API_CLIENT.md](docs/claude/FRONTEND/API_CLIENT.md#batched-queries-apibatchquery-useprefetchbatchqueries)

- ✅ **Route Guards** - `redirectToLoginUnlessAuthenticated()` redirects unauthenticated users to `/login?redirectTo=currentPath`. `redirectAuthenticatedUserAwayFromPublicPage()` redirects authenticated users away from login/signup. Guards preserve context params across redirects. Execute in route `beforeLoad` for instant feedback before component renders

- ✅ **Vite Build System** - Lightning-fast HMR during development, optimized production builds with tree-shaking and code splitting. Supports workspace dependency hot reload via Turborepo watch mode

---

## UI Components

**Accessible primitives and shared operational components built on Ariakit (`@ariakit/react`) and Tailwind CSS v4** (Radix is banned by the `no-radix` CI rule). Component stories run in Ladle with Playwright + `axe-core` browser tests.

### Done (Primitives)

- ✅ **Core Primitives** - `Avatar`, `Badge`, `Breadcrumb`, `Button`, `Card`, `Checkbox`, `CopyButton`, `Dialog`, `DropdownMenu`, `EmptyState`, `FormErrorAlert`, `Input`, `Label`, `List` / `ListRow`, `Pagination`, `PasswordInput`, `SearchableSelect`, `Select`, `SkeletonSized` / `SkeletonStatus` / `SkeletonText`, `SlugInput`, `Table`, `Tabs`

- ✅ **AppShell** - Main application layout with sidebar, header, flow banner, and breadcrumb navigation. Wires to Zustand store for current user, org, space

- ✅ **Sidebar** - Collapsible navigation menu with permission-based item filtering, active state, and route highlighting

- ✅ **UserMenu** - Profile dropdown with avatar, name, email, logout, and spoof badge for impersonation

- ✅ **TenantContextSelector** - Dropdown for switching organizations and spaces, updates URL params and global state

- ✅ **RuleBuilder** - Schema-constrained rule editor wrapping `@inixiative/rules-builder` (`useRuleBuilder`) for segments and email targeting

- ✅ **Table + Pagination** - Table primitive with sortable headers, fixed-page pagination (page numbers, per-page selector, record count) and infinite scroll (IntersectionObserver sentinel). Supports viewport scroll with sticky headers and window scroll. All items rendered in DOM (no virtualization) so text selection, Ctrl+F, and copy-paste work.

- ✅ **Data Hooks** - `usePaginatedData` and `useInfiniteData` manage search, filter, sort, and pagination state. `usePaginatedData` takes any list query, and every list page uses it. `queryCapabilitiesFromOpenApi` auto-generates configuration from the OpenAPI spec (searchable fields, orderable fields, enum filters). Scroll position persisted in `history.state` for back/forward restoration. Optional shareable URL sync (`?page=3&search=acme`).

- ✅ **Section Hash Navigation** - `useSectionHash` auto-discovers `data-section` elements via MutationObserver, syncs URL hash to most visible section. Dot-notation deep linking (`#usersTable.usr_abc123`) scrolls to specific rows.

### In Progress

- 🟡 **Form Components** - React Hook Form + Zod integration and shared primitives (`Input`, `Checkbox`, `Select`, `SearchableSelect`, `PasswordInput`, `SlugInput`, `FormErrorAlert`) are in place; additional controls (radio, switch, date picker) continue to be added as needed

- 🟡 **Specialized Builders** - Visual email builder, segment rule editor, and file browser UI are under active development

- 🟣 Visual JSON editor (ticket DEV-002)

---

## Frontend Hooks

**Reusable Custom Hooks** - Shared hooks extracted for consistent auth, data fetching, real-time streams, editors, and layout across apps. All hooks are type-safe and tested.

- ✅ **useSyncTenantContextWithUrlAndAuthorizeRoute()** - Initializes authentication state, syncs URL params (`?org=`, `?space=`) with store, handles redirects for auth/public routes. Call once in root component - sets up entire auth flow

- ✅ **useOptimisticMutation()** - Wrapper around TanStack Query mutations with optimistic updates for list operations. Instantly updates UI on create/update/delete, automatically rolls back on error. Prevents loading states for better UX

- ✅ **useValidateUniqueness()** - Real-time uniqueness validation for form fields (email, username, slug). Debounces input, calls API to check uniqueness, returns validation error. Integrates with React Hook Form

- ✅ **useEditor()** - Typed editor hook backed by the `editors` Zustand slice, reconciling dirty drafts against in-flight saves while blocking secrets from client editor state
- ✅ **useDataStreamSnapshot() / useDataStreamMessageListener()** - Subscribe to typed WebSocket data streams with exhaustive reducers and side-effect listeners sharing one open stream
- ✅ **useApiWebsocket()** - Mounted once at each app root. Every mounted query whose family is a key of `WS_CHANNELS` subscribes to its channel, and refetches when a business event publishes a refetch to that channel (a `websocket` handoff from the event handler). A change made by any user, request or job then refreshes every open view of that data, with no prop drilling or manual invalidation. [Learn more: WEBSOCKETS.md](docs/claude/WEBSOCKETS.md#publishing-a-refetch)

- ✅ **useBreadcrumbs()** - Generates breadcrumb trail from current route using navigation config. Returns array of `{ label, path }` objects for rendering breadcrumb navigation

- ✅ **useAuthStrategy()** - Detects and configures multi-provider authentication (email/password, OAuth, SAML). Returns available providers, handles provider selection, manages auth flow

- ✅ **hydrateAndCheckPermission()** - Hydrates a frontend record with parent/owner relations from auth/tenant state and evaluates `permissions.check(...)`; returns false when the record is missing. Reads the permissions slice, so it follows context switches (org/space changes)

- ✅ **useDebounce()** - Debounces rapidly changing values (search input, filter selections). Prevents excessive API calls. Configurable delay, cancels pending updates on unmount

- ✅ **useMediaQuery()** - Responsive design helper that returns boolean for media query matches. Use for conditional rendering based on screen size. Server-safe (returns false during SSR)

- ✅ **useAuthProviders()** - Fetches available auth providers for current org or platform. Used by login/signup to render correct OAuth buttons, show SSO option, or show password field based on configured providers
- ✅ **useApplyThemeClassToDocument()** - Reads and sets theme preference (light/dark/system). Syncs with Zustand ui slice, persists across sessions, applies Tailwind `dark:` class to document root. Returns `{ theme, setTheme, isDark }`
- ✅ **useDocumentTitleAndDescription()** - Sets `document.title` and meta description for the current route. Accepts raw strings or template with app name. Called in page components to keep browser tab titles contextual
- 🟡 **useApplySpaceThemeCssVariables()** - Hook exists but returns mock values; space theming not yet wired to real data

---

## Developer Experience

**Fast Iteration with Strong Guardrails** - Lightning-fast hot reload across monorepo, comprehensive test suite with factories, automatic code generation, strict type checking, and custom lint rules. Everything optimized for velocity without sacrificing quality.

### Development Workflow

- ✅ **Turborepo Watch Mode** - Hot reload across workspace dependencies. Change shared package code and all consuming apps reload instantly. No manual rebuilds. `turbo watch local` runs all apps, `turbo watch local#api` filters to specific package. Task caching skips unchanged work

- ✅ **Bun Hot Reload** - Native `--hot` flag reloads API/worker on file changes in <100ms. Vite HMR for frontends preserves React state across edits. Development iteration loop measured in milliseconds, not seconds

- ✅ **Path Aliases** - Clean imports with `#/` (internal) and `@template/*` (cross-package). No `../../../` relative imports. TypeScript and build tools resolve aliases automatically. Custom lint check enforces usage

- ✅ **Worktree Slot Scripts** - `bun run worktree:create`, `worktree:list`, and `worktree:destroy` allocate isolated ports, `.env*` files, Postgres databases, and MinIO buckets per branch (with `--skip-db` for docs-only edits)

### Testing & Quality

- ✅ **Workspace Test Suite with Bun Test Runner** - Unit, integration, DB-backed API, and frontend component tests run through `bun run check` (`check:all`), with Postgres-sharded parallel API execution and Ladle/Playwright story tests (`test:browser:stories`)

- ✅ **Test Factories with Faker** - `create*()` and `build*()` functions generate realistic test data. `create*()` persists to DB, `build*()` is in-memory only. Auto-infers relationships and blocks impossible polymorphic states at factory time. Override only what matters for your test. Entities expose `__serialize()` for API/UI-shaped assertions (converts `Date` fields to ISO strings). Tests run against a dedicated test database

- ✅ **Mock Webhook Receiver** - Test module mounts a `POST /test/webhook` endpoint in test environment only. Stores received webhook payloads in-memory (`receivedWebhooks[]`) so tests can assert on delivery, headers, and RSA-SHA256 signatures. `clearReceivedWebhooks()` resets between tests. Enables real end-to-end webhook delivery tests without external services

- ✅ **Automatic Test Cleanup** - The db client registers the test tracker in every test process (no per-file opt-in), and a database hook records each table a test writes. `cleanupTouchedTables()` empties only those tables, per file. Lint rules forbid calling `registerTestTracker()` in a test and deleting rows by hand in after hooks (DB-004)

- ✅ **React Testing Library** - Component tests follow best practices (test behavior, not implementation). User-centric queries (getByRole, getByLabelText). Async utilities for loading states

### Type Safety & Code Generation

- ✅ **TypeScript Strict Mode** - Strictest compiler settings across all packages. `any` avoided in application code (rare casts only at framework/type boundaries), null checks enforced, proper error handling required. Catches bugs at compile time, not runtime

- ✅ **OpenAPI SDK Auto-Generation** - Type-safe client SDK generated from route definitions. Every endpoint becomes typed function with request/response inference. Changes to API automatically flow to frontend types. Run `generate:sdk` after route changes

- ✅ **Prisma + Zod Generation** - Prisma client and Zod schemas auto-generated from schema. Input schemas for validation, model schemas for responses. Run `db:generate` after schema changes. Never manually write validation schemas

- ✅ **Route Tree Generation** - TanStack Router scans route files and generates type-safe routing tree. Navigation autocompletes paths, params strongly typed. Run `generate:frontend` after adding routes

### Linting & Formatting

- ✅ **Biome** - Fast linting and formatting (10x faster than ESLint+Prettier). Consistent code style across monorepo. Auto-fix on save. `bun run lint` checks all packages

- ✅ **Custom Lint Checks** - Three custom validators run after Biome: `check-import-aliases.sh` (enforces `#/` imports), `check-generated-files.sh` (ensures Prisma/OpenAPI SDK up to date), `run-post-biome-checks.sh` (orchestrates all checks). Prevents common mistakes

- ✅ **Custom CI Architecture Rules** - `scripts/ci/run-ci-rules.sh` executes shell and TypeScript AST rules in `scripts/ci/rules/` (enforcing `makeController`, `no-db-params`, `no-manual-deleted-at-null`, `no-manual-permission-middleware`, `no-raw-transaction`, `bearer-only-auth`, `no-radix`, `no-go-style-errors`, `polymorphic-parties-follow-their-name`, `doc-freshness`, `ui-tests-serialize-factory-records`, and more). `--test` runs every rule's pass/fail fixtures under `scripts/ci/rule-violations/*`

- ✅ **Optional Pre-commit Hooks** - Git hooks available for local validation before commit. Not enforced (developer choice) but recommended. Runs lint + type check on staged files

### Boilerplate Reduction

- ✅ **makeController() Factory** - Generates type-safe responders from route definition and validates outgoing responses against the declared schema, eliminating manual response construction and validation boilerplate

- ✅ **makeError() Factory** - Standardized error creation with guidance text. No more manual HTTPException construction. Consistent error shapes across API

- ✅ **Route Templates** - Pre-built patterns (`readRoute`, `createRoute`, `updateRoute`, `deleteRoute`, `actionRoute`) turn repetitive endpoint plumbing into compact declarative specs while enforcing OpenAPI, permission, and response consistency

- ✅ **Data Config Builder** - `queryCapabilitiesFromOpenApi(operationId)` reads the OpenAPI spec and auto-generates searchable fields, orderable fields, and enum filters. One line of config per table/list view. `usePaginatedData` and `useInfiniteData` consume the config and produce query objects, pagination props, and scroll restoration

- ✅ **Route Guards** - Reusable auth/permission checks with automatic redirects and context preservation. Drop `beforeLoad: redirectToLoginUnlessAuthenticated()` in route definition - done

[Learn more: TESTING.md](docs/claude/TESTING.md) | [DEVELOPER.md](docs/claude/DEVELOPER.md)

---

## Infrastructure & DevOps

**Production-Grade Operations Toolkit** - Complete observability with structured logging, optional distributed tracing, error tracking, and Redis-backed caching. Environment management via Infisical, containerized local development with Docker Compose, and comprehensive database utilities for backups and cloning.

### Logging & Observability

- ✅ **Structured Logging (Pino + Consola)** - Unified logger (`packages/shared/src/logger/logger.ts`) uses `pinoAdapter` in production, staging, and PR environments and `consolaAdapter` in local/test for readable terminal output. Automatically injects AsyncLocalStorage scopes, OpenTelemetry `trace_id`/`span_id`, and sensitive-field masking (`maskLogValue`). Configurable log levels via `LOG_LEVEL` env var. [Learn more: LOGGING.md](docs/claude/LOGGING.md)

- ✅ **Log Scopes** - Tag logs with execution context (`LogScope`: `api`, `db`, `worker`, `seed`, `ws`, `test`, `auth`, `cache`, `hook`, `job`, `email`, plus custom scopes). Scopes automatically nest and propagate through async call stacks via AsyncLocalStorage. Manual scope override via last argument: `log.info('msg', LogScope.db)`

- ✅ **Request ID Correlation** - Every API request gets unique ID that flows through all logs, DB queries, and error traces. Enables debugging by following single request through entire system. ID generated in middleware and scoped via AsyncLocalStorage

- ✅ **OpenTelemetry Integration** - OTLP-compatible distributed tracing and metrics ready to use. Auto-instruments HTTP requests (excluding `/health`) and Prisma queries when `OTEL_EXPORTER_OTLP_ENDPOINT` configured. Sends to any OTLP backend (BetterStack, Datadog, Honeycomb, etc.). Skipped in local/test to avoid performance overhead. Dynamic imports ensure zero cost when disabled

- ✅ **Error Reporter Adapter** - `errorReporter` singleton via adapter pattern (`resolveAdapterForEnvironment`). Sentry adapter used in prod/staging/pr when `SENTRY_ENABLED=true` and `SENTRY_DSN` set; console adapter used everywhere else. Error middleware routes all 5xx exceptions through the adapter — swapping providers requires no application code changes (ticket INFRA-009)

### Environment & Secrets

- ✅ **Infisical Secrets Management** - Centralized secret storage. Three environments: pr (ephemeral preview), staging, prod. Secrets injected at runtime via `with-env.sh` wrapper script - no env files committed to repo. CLI installed via init script

- ✅ **Environment Composition** - `with-env.sh` script composes environment and runs commands: `bun run with prod api turbo watch local#api`. Enables running local code against production secrets for debugging. Supports per-app environments (api, web, admin, superadmin)

- ✅ **Smart Env File Sync** - `sync-env.sh` intelligently manages local environment files. Creates `.env.local`/`.env.test` from examples if missing. More importantly, adds missing keys to existing env files when example is updated - automatically appends new variables without overwriting existing values. Prevents "missing environment variable" errors when pulling latest code

- ✅ **Three Deployment Environments** - pr (ephemeral, auto-created per PR), staging (pre-production validation), prod (production). Each has isolated Infisical project and database. PR environments auto-cleaned after merge

### Caching & Performance

- ✅ **Redis with IORedis** - Distributed caching layer (Redis 7 alpine). Singleton connections with automatic reconnection, error handling, and connection pooling. Tests get one shared in-memory `ioredis-mock` client (`createRedisConnection` in test); a test that needs real Redis (BullMQ job schedulers) opens its own connection

- ✅ **Redis Use Cases** - Sign-in handshake sessions and one-time tokens (BetterAuth `secondaryStorage`, 10 minutes), cached reads via `fetchThroughCache()` (API tokens 10min, user lookups, permission hydration), BullMQ job queue persistence, WebSocket pub/sub for multi-server broadcasting, rate-limit windows, locks

- ✅ **Namespace Support** - Redis keys prefixed by use case (`redisNamespace`: bull, cache, cacheWritten, cacheGeneration, cacheQueued, job, ws, otp, session, limit, lock, lane, rollingCache) preventing collisions and enabling selective cache clearing

- ✅ **Transaction Cache Overlay** - `fetchThroughCache()` inside `db.txn` reads through a per-transaction overlay: the transaction reads its own writes, a rollback leaves nothing cached, and at commit each group of keys is one Lua call, with every key behind its own generation fence. Written keys are cleared before the transaction's locks are released and a failed clear makes `db.txn` throw; read-only keys are published after, and a failure only counts `cache.publish.failed`. [Learn more: REDIS.md](docs/claude/REDIS.md#fetchthroughcache-inside-a-transaction)

- ✅ **Create-If-Missing Fence and Lock Sets** - `db.findForUpdate(model, where, { upserting: true })` fences a row that does not exist yet with a Redis key lock held until the transaction settles; one field may list values to fence a batch as one lock set (one token, one heartbeat, one release, one Lua call per step). A wait past `waitMs` throws `FindForUpdateLockTimeoutError`, answered 409. `db.withLock` holds any `makeLock` lock around `fn` outside a transaction, or until the transaction settles inside `db.txn()` (joining a key the transaction already holds). [Learn more: DATABASE.md](docs/claude/DATABASE.md#row-locks-and-create-if-missing)

- ✅ **Multiple Redis Connections** - Main client (general operations), dedicated subscriber (pub/sub is blocking), separate BullMQ connections per queue/worker. Prevents blocking operations from interfering

### Database Operations

- ✅ **Docker Compose for Supporting Services** - Containerized PostgreSQL 18 (alpine) and Redis 7 (alpine) for local development. One command setup: `docker compose up`. Persistent volumes for data, health checks, automatic restarts. Bun servers (API, worker, frontends) run natively via Turborepo watch mode, not in containers

- ✅ **Database Utilities** - `db:dump` (pg_dump to file), `db:restore` (restore from dump), `db:clone` (duplicate database with new name). Clone auto-truncates webhook subscriptions to prevent duplicate deliveries to external systems in copied environments

- ✅ **Migration Safety** - Prisma migrations version-controlled. Push schema changes with `db:push` (dev), generate migrations with `db:migrate` (prod). Auto-generates Prisma client and Zod schemas after schema changes

### Coming Soon

- 🟡 **Adapter Primitives** (ticket INFRA-009) - `resolveAdapterForEnvironment` + `makeAdapterRegistry` in `@template/shared/adapter` are the base primitive. Error reporter, Pino/Consola logger, and S3/MinIO file storage adapters have shipped; payments (`FIN-001`) remain in progress

- 🟣 **Product Analytics** (ticket INFRA-010) - User behavior tracking for product decisions. Evaluating OpenPanel, Mixpanel, or internal solution. Track page views, feature usage, funnels, retention

- 🟣 **CI/CD Hardening** (ticket INFRA-003) - Enhanced GitHub Actions workflows after platform decisions stabilize. Automated tests, security scans, deployment gates, rollback automation

- 🟣 **Platform Baseline Finalization** (ticket INFRA-005) - Lock down hosting provider, observability stack, CDN, DNS, monitoring thresholds

- 🟣 **Tenant Isolation Validation** (ticket INFRA-006) - Automated test matrix verifying organization/space data isolation. Ensure User A cannot access User B's data under any circumstance

- 🟣 **Data Lifecycle Operations** (ticket INFRA-007) - GDPR/CCPA compliance tools for data retention policies, user data export, complete account deletion

- 🟣 **Disaster Recovery** (ticket INFRA-008) - Regular backup verification, restore drills, RTO/RPO definitions, runbooks for data loss scenarios

---

## Architectural Patterns

- ✅ **Context Isolation in Batch API** - Each request in a batch gets its own isolated AppEnv (db, auth, permissions). Prevents one batch operation from leaking context into another. Transaction strategies (transactionAll, transactionPerRound) wrap operations without sharing mutable state
- ✅ **Multi-Strategy Authentication** - Single middleware chain handles person JWTs, Bearer API tokens, and API-token URL params (never cookies or sessions). Strategy auto-detected from request headers — no route-level branching. Spoof header (`x-spoof-user-email`) layered on top for superadmin impersonation
- ✅ **False Polymorphism** - Polymorphic relationships (Token owner, CustomerRelationship) use explicit FK columns instead of type + ID string pairs. Each possible owner type has its own nullable FK. Prisma enforces referential integrity per FK. PolymorphismRegistry centralizes constraints, validation, and FK resolution
- ✅ **Dynamic Schema Generation** - Prisma schema split across one file per model in `prisma/schema/`. Build step concatenates files before generation. Reduces merge conflicts, enables per-model organization, and makes large schemas navigable
- ✅ **Permission-Based Menu Rendering** - Navigation config declares required permissions per item. Menu rendered by evaluating each item's permission against `@inixiative/permissions`. Items hidden (not just disabled) if user lacks permission. Re-evaluated on context switch (org/space change)
- ✅ **Encryption Versioning** - Each encrypted field stores the key version used to encrypt it. Rotation job queries fields WHERE version < current and re-encrypts in batches. CI blocks deploys if version gaps or downgrades detected. Dual-key window (current + previous) enables zero-downtime rotation
- ✅ **Hierarchical Permission Inheritance** - Space permissions cascade from parent organization. Org owners automatically granted owner access to all spaces. Permission middleware resolves hierarchy at check time — no denormalization needed
- ✅ **Request Context Scoping** - AppEnv created per request via AsyncLocalStorage. Contains db client, user, org, space, permissions — all scoped to the current request. No global state. Middleware enriches context; controllers read from it. Concurrent requests never share context
- ✅ **Factory Pattern for Test Data** - `create*()` / `build*()` factories auto-infer relationships (creating a Token auto-creates owning User/Org/Space if not provided). Override only test-relevant fields. Use `entity.__serialize()` when tests need API-shaped values (string timestamps). Shared across all test files, zero duplication

---

## Coming Soon (Ticketed Roadmap)

Finish files and billing first while work on the email builder continues. Custom fields and forms come next.

| Timing | Project | Current state | Next milestone |
|---|---|---|---|
| First | Files | [Artifact sharing](./tickets/archived/FEAT-009-file-management.md) and [file versions](./tickets/archived/FEAT-029-file-storage-and-versioning.md) | Finish [bindings and copy-on-revoke](./tickets/FEAT-030-resource-bindings-and-lazy-copy.md), [webhooks](./tickets/FEAT-031-artifact-webhooks.md) and the [browser for sharing and version history](./tickets/FEAT-032-file-browser-ui.md). [#378](https://github.com/inixiative/template/pull/378) covers the first pass on bindings. |
| First | Billing | [#329](https://github.com/inixiative/template/pull/329) is in review | Mount the [billing](./tickets/FIN-001-financial-fiat.md) controls, send usage events and propagate account redaction to Polar. Verify checkout, the portal, webhooks, usage and cancellation in the sandbox. Feature gating follows the flag work. |
| In parallel | Email builder | Template and component APIs, rules, preflight checks, delivery and logs | Build the [visual editor](./tickets/COMM-001-email-system.md) for composing, previewing and saving templates and reusable components. |
| Next | Custom fields and forms | Settings already use typed attributes. | Use those attributes for [tenant-defined fields](./tickets/FEAT-020-custom-fields-eav.md). Publish [versioned forms](./tickets/FEAT-037-forms.md) and review submissions through inquiries. |

**Workflows** are a separate design question. Start with a case that needs several coordinated steps, such as [sending an invitation after a referral is approved](./tickets/FEAT-023-typed-inquiry-actions.md). Forms can ship independently of that work and of [member participation in customer relationships](./tickets/FEAT-039-members-as-customer-relationship-parties.md).

**After fields and forms**, finish [segment editing and member management](./tickets/FEAT-021-segments.md). Segment rules, reconciliation, membership overrides and list pages already exist.

**Deferred work** includes [feature flags](./tickets/FEAT-003-feature-flags.md) and [inheritance](./tickets/FEAT-022-feature-flag-inheritance.md). Revisit [persistent notifications](./tickets/FEAT-012-notifications.md) with a mobile app.

**Engineering work** includes a separate [CI and deployment project](./tickets/INFRA-003-cicd.md). The [tenant isolation matrix](./tickets/INFRA-006-tenant-isolation-test-matrix.md) tracks additional verification. [Addresses](./tickets/FEAT-010-addresses.md) are deferred pending an international address survey.

See the [backlog](./tickets/kanban-backlog.md) for other work, including SSO, localization, observability, retention and recovery. [Completed tickets](./tickets/archived/) preserve the original designs.

---

## Tech Stack

**Backend:**
- Bun (`1.4.4`, `.bun-version`)
- Hono (`@hono/zod-openapi`)
- Prisma 7 (`@prisma/adapter-pg`) on PostgreSQL 18
- Redis 7 (`ioredis`) & BullMQ
- BetterAuth (sign-in handshake + OAuth) & stateless ES256 person JWTs
- `@inixiative/permissions`, `@inixiative/json-rules`, `@inixiative/field-map`, `@inixiative/transitions`, `@inixiative/integrations`
- Pino (production/staging/PR logging) & Consola (local/test logging)
- OpenTelemetry & Sentry
- MinIO / S3-compatible object storage

**Frontend:**
- React 19 & TypeScript 6 (pinned by `@inixiative/config`)
- TanStack Router & TanStack Query
- Zustand
- Vite 8 & Tailwind CSS v4
- Ariakit (`@ariakit/react`) & `@inixiative/rules-builder`
- `@simplewebauthn/browser` (Passkeys) & `@iconify/react`

**Developer Tools:**
- Turborepo
- Bun native test runner, React Testing Library, Ladle, Playwright & `@axe-core/playwright`
- Biome
- Docker Compose (Postgres, Redis, MinIO)
- Infisical (secrets management)
- `@hey-api/openapi-ts` (SDK generation) & Scalar (API docs)
- `@inixiative/atlas`, `@inixiative/config`, `@inixiative/vcr`, `@inixiative/infra`

---

## 🎯 Unique Selling Points

- ⭐ **Multi-Provider Auth & 2FA** - Per-org OAuth/SAML with encrypted secrets, stateless ES256 person JWTs, TOTP, passkeys, and step-up verification
- ⭐ **Unified RBAC/ABAC/ReBAC/RuBAC Permissions** - Declarative access control on your own Postgres rows via `@inixiative/permissions` and `@inixiative/json-rules`, with reflection and grantor-checked entitlements
- ⭐ **Batch API** - Execute multi-round operations atomically with result interpolation and upfront rate-limit charging
- ⭐ **Route Templates & CI Architecture Rules** - Declarative OpenAPI 3.1 endpoints, generated SDK, and self-tested AST/shell CI rules keeping invariants enforceable
- ⭐ **Navigation Config** - Declarative, context-aware, permission-based menus shared across apps
- ⭐ **DB-Backed Test Factories** - Automatic relationship inference, polymorphic guardrails, and touched-table cleanup across sharded test runs
- ⭐ **Production-Ready Backend** - Transaction-aware hooks, soft-delete cascades, job queue with lanes/outbox/rolling caches, webhooks, WebSocket data streams, and OpenTelemetry
- ⭐ **Field-Level Encryption** - AES-256-GCM with registry auto-discovery, AAD binding, dual-key rotation, and pre-deploy CI validation
- ⭐ **Developer Experience** - Hot reload, isolated worktree slot scripts, monorepo tooling, and end-to-end type safety
- 🟣 **AI-Native** - Built-in skills, rules, agents, and MCP exposure (ticketed in `API-004` / `DOC-002`)
