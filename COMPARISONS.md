# How This Template Compares

<!-- toc:start -->

## Contents

- [The Cross-Cutting Advantage](#the-cross-cutting-advantage)
- [1. Authentication](#1-authentication)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [2. Authorization & Permissions](#2-authorization--permissions)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [3. Database & ORM](#3-database--orm)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [False polymorphism](#false-polymorphism)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Redis cache layer](#redis-cache-layer)
  - [Mutation lifecycle hooks](#mutation-lifecycle-hooks)
  - [Honest assessment](#honest-assessment)
- [4. Background Jobs & Cron](#4-background-jobs--cron)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [5. Webhooks](#5-webhooks)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [6. Field-Level Encryption](#6-field-level-encryption)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [7. API Framework & Routing](#7-api-framework--routing)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The bracket query system](#the-bracket-query-system)
  - [The batch API](#the-batch-api)
  - [Honest assessment](#honest-assessment)
- [8. Error Handling & Structured Errors](#8-error-handling--structured-errors)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [9. Event System](#9-event-system)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [The gap no one fills](#the-gap-no-one-fills)
  - [Honest assessment](#honest-assessment)
- [10. Email System](#10-email-system)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [11. WebSocket Infrastructure](#11-websocket-infrastructure)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [12. Multi-Tenancy](#12-multi-tenancy)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [13. Developer Experience](#13-developer-experience)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [14. Observability & Infrastructure](#14-observability--infrastructure)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [15. Middleware & Request Pipeline](#15-middleware--request-pipeline)
  - [What the template provides](#what-the-template-provides)
  - [Comparison](#comparison)
  - [Honest assessment](#honest-assessment)
- [16. Shared Utilities & Cross-Cutting Concerns](#16-shared-utilities--cross-cutting-concerns)
  - [What the template provides](#what-the-template-provides)
  - [Why this matters](#why-this-matters)
  - [Honest assessment](#honest-assessment)
- [17. Frontend Architecture](#17-frontend-architecture)
  - [What the template provides](#what-the-template-provides)
  - [In progress (not yet production-grade)](#in-progress-not-yet-production-grade)
  - [Comparison](#comparison)
  - [Zustand store slices](#zustand-store-slices)
  - [Custom hooks](#custom-hooks)
  - [Shared pages across apps](#shared-pages-across-apps)
  - [Honest assessment](#honest-assessment)
- [Summary: Where the Template Stands](#summary-where-the-template-stands)
  - [Features no alternative provides](#features-no-alternative-provides)
  - [Where the template matches best-in-class](#where-the-template-matches-best-in-class)
  - [Where the template has room to grow](#where-the-template-has-room-to-grow)

<!-- toc:end -->

> Every system in this template exists because nothing off-the-shelf solved the problem completely. This document compares each system against the alternatives — managed services, open-source libraries, and typical homegrown approaches at companies of different sizes.
>
> We're honest about where this template is ahead, where it's on par, and where it's a foundation rather than a finished product.

---

## The Cross-Cutting Advantage

Before comparing individual systems, there's one architectural property that no combination of managed services can replicate:

**Everything lives in the same database, within the same transaction boundary, using the same rules engine.**

- Permissions, jobs, cron, webhooks, email templates — all PostgreSQL rows.
- `@inixiative/json-rules` compiles to Prisma queries AND raw SQL from a single definition.
- Side effects (webhooks, jobs, cache invalidation) fire only after transactions commit via `db.onCommit()`.
- `@inixiative/permissions` reflection compiles rules into Prisma `where` predicates (`admittedRecordsWhere`), so checking who or what is authorized happens inside the same database transaction.

The moment permissions live in a hosted authorization service, jobs live in Redis, and webhooks live in Svix, you've lost transactional consistency across all of them. Keeping the data and rules in one database lets you query authorized records and enqueue side effects in a single atomic transaction.

---

## 1. Authentication

### What the template provides
BetterAuth sign-in with email/password + OAuth that ends in a self-issued ES256 person JWT (no sessions after sign-in; revocation by a per-user `jwtVersion` the JWT carries; signing keys under the template field encryption), two-factor authentication (TOTP with encrypted secrets + Redis replay guard, WebAuthn passkeys, `scrypt` backup codes, and 15-minute step-up verification), per-organization custom OAuth/SAML providers with AES-256-GCM encrypted client secrets, bearer tokens with SHA-256 hashing and 10-minute Redis cache, URL token fallback for email/download contexts, hierarchical token scopes (User → Organization → Space), personal access tokens with expiry and usage tracking, superadmin spoofing with audit headers, and credential restrictions (`forbid: { tokens, jwt, spoof, batch }`) per route.

### Comparison

| Feature | Template | Clerk | Auth0 | WorkOS | BetterAuth (raw) | Homegrown |
|---------|----------|-------|-------|--------|-------------------|-----------|
| Email/password + OAuth | Yes | Yes | Yes | Yes | Yes | Usually partial — missing email verification or OAuth callback edge cases |
| Per-org OAuth/SAML config | Yes (self-managed, AES-256-GCM encrypted) | Enterprise add-on | Yes (vendor-managed) | Yes (vendor-managed) | No | Almost never — most startups hard-code a single OAuth provider |
| Bearer tokens (SHA-256 hashed, Redis-cached) | Yes | No | No | No | Basic plugin | Usually plaintext in DB, no caching |
| URL token fallback | Yes | No | No | No | No | No |
| Hierarchical token scopes (User/Org/Space) | Yes | No | No | No | No | No — most startups have flat user-level tokens |
| PATs with usage tracking | Yes | Yes (machine tokens) | Yes (M2M tokens) | No | No | Rare — usually no `lastUsedAt` tracking |
| Superadmin spoofing with audit headers | Yes | Actor JWT | Deprecated | Yes (dashboard only) | No | Direct DB access with no audit trail |
| Per-token rate limiting | Yes | Partial (org-level) | Partial (tenant-level) | No | No | No — global rate limits at best |
| Self-hosted, open source | Yes | No | No | No | Yes | Yes |

### The gap no one fills
No managed service or library provides hierarchical token scopes, SHA-256 hashed bearer tokens with Redis cache, URL token fallback, AND per-token rate limiting together. Each solves 60-70% of the auth surface. The template fills the remaining 30-40% with custom code on top of BetterAuth.

### Honest assessment
The template's auth is production-grade for the features it implements, including TOTP, passkeys, backup codes, and step-up verification. Per-org SAML is schema-ready and functional at the config layer, but there is no customer-facing self-serve SSO portal like WorkOS provides.

---

## 2. Authorization & Permissions

### What the template provides
RBAC, ABAC and ReBAC in one engine, [`@inixiative/permissions`](https://github.com/inixiative/permissions), deciding on your own Postgres rows: roles per tenant (organization and space), relation walks through the schema, conditions in json-rules, entitlements an owner can hand on, delegates (tokens and integrations) that act for their owner, and rules a tenant can write on its own records. Every route declares its check, and the rows a check loads are cached in Redis and cleared on write. Everything is JSON in the database; nothing is a policy file shipped on deploy.

### Comparison

| Feature | Template | SpiceDB / OpenFGA | Oso Cloud | Cerbos | CASL | Homegrown |
|---------|----------|-------------------|-----------|--------|------|-----------|
| RBAC + ABAC + ReBAC in one model | Yes | Yes | Yes | RBAC + ABAC, no relation walks | RBAC + ABAC | Flat role column |
| Decides on your own rows, no second store | Yes | No, tuple store you sync | No, fact store you sync | Attributes passed per request | Rules built per request | Yes |
| Rules are JSON data | Yes (json-rules) | DSL; OpenFGA's model is JSON | Polar | YAML | Serializable rules | No |
| A tenant writes a rule on one of its records | Yes, can only widen | Parameters per tuple; logic is global | Facts per record; logic is global | No | No | No |
| Delegation re-checked against its grantor at every use | Yes | No | No | No | No | No |
| Delegates (tokens, integrations) capped at their owner | Yes | Modelled by hand | Modelled by hand | Modelled by hand | Manual | Rare |
| Tenant hierarchy (organization, space) | Yes | Modelled in the graph | Via Polar | Via derived roles | Manual | Manual |
| Every route enforces a declared check | Yes | No | No | No | No | `if (role !== 'admin')` |
| Schema from Prisma metadata | Yes (field-map) | No | No | No | No | No |
| "Which records can I read" as one query | Yes (`admittedRecordsWhere` via reflection + `toPrisma`) | Id lists | Yes (`list_local`) | Yes (query plans) | Yes (`accessibleBy`) | Hand-written |

The library's full comparison, with a source for every cell: [COMPARISON.md](https://github.com/inixiative/permissions/blob/main/COMPARISON.md).

### The gap no one fills
The Zanzibar family and Oso Cloud keep their own copy of your relationships. User created? Write a tuple. Role changed? Write another. Tenant switched? Update the graph. You now have two sources of truth, dual writes and consistency tokens. Here the check reads the rows that already exist. No sync, no drift, no state where permissions say yes but the record is gone.

The other half is who can change the rules. Every system lets an operator edit the policy. Here a tenant can write a rule on one of its own records, validated before it is saved, and it can only widen access. Policy grows per tenant instead of being one document a team has to edit for everyone.

And delegation stays honest. Every entitlement is backed by whoever granted it, and every check asks that grantor again, up the whole chain. Demote anyone in the chain and everything they handed on stops on the next request, with nothing to clean up.

### Honest assessment
Reflection compiles permission rules to Prisma `where` clauses (`admittedRecordsWhere`) for permission-filtered list queries, while per-record checks evaluate in-process against Redis-cached rows. The engine is TypeScript only, has no decision log or visual playground yet (`FEAT-008`), and has no deny rules by design: you narrow by composing a stricter rule.

---

## 3. Database & ORM

### What the template provides
Prisma 7 + PostgreSQL 18 with: automatic transaction merging via AsyncLocalStorage + Proxy, transaction-aware lifecycle hooks (beforeCreate, afterUpdate, afterDelete) that execute inside the transaction and roll back with it, post-commit callbacks (`db.onCommit()`), post-transaction job queue, automatic soft-delete scoping (across reads, nested includes, and optional to-one relations) paired with topological soft-delete cascades and generalized `deleteImpact` previews, split per-model schema files, `@inixiative/field-map` (`prismaMap.gen.ts`), test factories with Faker and auto-inferred relationships from Prisma metadata, UUID v7 for time-sortable IDs, hydration system for recursive relationship loading with N+1 prevention via PendingMap deduplication, pass-the-delegate pattern for type-safe queries without generics, auto-generated Zod schemas, false polymorphism with explicit FKs and validation (`PolymorphismRegistry`), transactional Redis cache overlay, create-if-missing row fences (`findForUpdate` with lock sets), blocked `createMany`/`updateMany` forcing `AndReturn` variants for hook support, request-scoped query tagging, and partial unique indexes + `RulesRegistry` row checks.

### Comparison

| Feature | Template | Prisma 7 (native) | Drizzle | TypeORM | Sequelize | MikroORM |
|---------|----------|--------------------|---------|---------|-----------|----------|
| Transaction-aware hooks (execute inside tx, roll back with it) | **Yes** | No | No hooks | Hooks fire before commit | Hooks fire before commit | Most startups have no hooks — side effects fire from controllers regardless of tx state |
| Post-commit callbacks | **Yes** (`db.onCommit()`) | No | No | Community pkg | **Native** (`afterCommit`) | Almost never — webhooks/emails fire immediately, causing phantom deliveries on rollback |
| Auto transaction merging (ALS + Proxy) | **Yes** | No (open request) | Community lib | Community lib | ALS propagation (no merge) | Transactions passed manually or not used at all |
| Automatic soft-delete scoping + topological cascades + impact preview | **Yes** | Manual | Manual | Partial (`@DeleteDateColumn`) | Partial (`paranoid`) | Manual `deletedAt: null` everywhere (leaks on nested includes) |
| Test factories with relationship inference | **Yes** | No | No | No | No | Manual setup per test — boilerplate to create a user with org membership |
| Hydration with N+1 prevention | **Yes** (PendingMap) | `include` (no dedup) | No | Eager loading | Eager loading | `populate` with N+1 problems that surface at scale |
| Split schema (file per model) | **Yes** | **Native** (v6.7+) | Schema-as-code | Entities | Models | Entities |
| UUID v7 (DB-generated) | **Yes** (`uuidv7()`) | Manual | Manual | Manual | Manual | Manual |
| False polymorphism with FK enforcement + registry | **Yes** | Manual SQL | Manual SQL | Manual SQL | Manual SQL | Manual SQL |
| Blocked unsafe operations | **Yes** (forces `AndReturn`) | No | N/A | No | No | No |

### False polymorphism

Prisma has no native polymorphism support. Rails does (`belongs_to :commentable, polymorphic: true`), but Rails-style polymorphism uses `(modelType, modelId)` composite columns — no FK constraint, meaning orphaned references are silent and common, and the query planner gets no type information.

The template uses explicit FK columns per related type instead. This gives you: real FK constraints enforced at the DB level, typed indexes that are ~2x faster than composite `(type, id)` indexes because the planner knows exactly what it's joining, and no runtime type discrimination in application code. Prisma happens to handle these explicit FK queries well, so you get the schema clarity without losing query ergonomics.

It's not a workaround for a missing Prisma feature — it's a pattern that's strictly better than what Rails offers for the common case, filling a gap that Prisma doesn't address at all.

### The gap no one fills
**No TypeScript ORM provides transaction-aware hooks that execute inside the transaction, roll back on failure, AND defer side effects to post-commit as a unified system.** This is the exact problem that causes webhooks to fire on rolled-back financial transactions. Every TypeScript ORM either fires "after" hooks before commit (risking phantom side effects) or has no hook system at all. Sequelize has native `afterCommit` but no transaction-aware entity hooks; Rails 8.2 + Sidekiq solves the post-commit half but lives in a different language stack. The template's mutation lifecycle + `db.onCommit()` brings both halves to the Prisma + Bun + Hono ecosystem.

### Redis cache layer

The template's Redis caching deserves separate mention: composite cache keys with alphabetical sorting for consistency, SCAN-based pattern clearing (non-blocking, unlike `KEYS`), a transactional cache overlay (so transactions read their own writes, rollbacks cache nothing, and commits flush via single-round Lua scripts behind generation fences), thundering herd prevention, dedicated key namespaces (`bull`, `cache`, `cacheWritten`, `cacheGeneration`, `cacheQueued`, `job`, `ws`, `otp`, `session`, `limit`, `lock`, `lane`, `rollingCache`), and a `cacheKeysByModel` registry that auto-generates invalidation keys per model.

Most startups use Redis as a flat key-value store with `KEYS *` for clearing and no null-value caching. The template's cache layer is closer to what you'd find at a mid-to-large company that's already been burned by thundering herds and blocking `KEYS` calls in production.

### Mutation lifecycle hooks

Five hook types execute inside transactions in a defined order: rules validation (json-rules) → immutable field stripping → DB write → cache invalidation → webhook delivery. The cache and webhook hooks use `db.onCommit()` to defer side effects. The immutable fields hook auto-infers immutability from foreign keys and supports 3+ levels of nested stripping. The webhook hook detects no-op updates (only tracking fields changed) and skips delivery.

This is the system that prevents webhooks from firing on rolled-back transactions and prevents accidental FK reassignment. No ORM provides this as a built-in.

### Honest assessment
The database layer is the deepest engineering in the template. The transaction merging, soft-delete scoping and cascades, transactional cache overlay, and hook system are production-grade. The hydration system's PendingMap deduplication prevents N+1 without DataLoader's complexity. The blocked `createMany`/`updateMany` is an opinionated choice that trades convenience for safety — not every team will agree. The mutation lifecycle hooks are genuinely novel — no ORM offers transaction-aware hooks with ordered execution, immutable field enforcement, and post-commit side effects in a single system.

---

## 4. Background Jobs & Cron

### What the template provides
BullMQ with three job constructor patterns: `makeJob()` for standard concurrent operations, `makeSingletonJob()` with token-fenced Redis distributed locks (5-minute TTL, 1-minute heartbeat) and enqueue deduplication, and `makeSupersedingJob()` where newer jobs cancel older ones (and their children) by dedupeKey via polling + AbortController. Staged fan-out jobs (`{ stages, finish }`), fast/slow priority lanes with a `JobOutbox` overflow buffer, and declarative `makeRollingCache` scheduled refreshers. Automatic retries with exponential backoff (3 attempts, 5s base). `CronJob` database model with schedule persistence, last/next run tracking, and manual triggering via admin endpoints. Graceful shutdown with timeout. Post-transaction job queue ensuring jobs fire only after successful commit.

### Comparison

| Feature | Template | BullMQ (raw) | Trigger.dev | Inngest | Graphile Worker | Temporal |
|---------|----------|-------------|-------------|---------|-----------------|----------|
| Standard jobs | Yes | Yes | Yes | Yes | Yes | Yes |
| Singleton (mutex) | Yes (Redis lock) | Dedup option | Concurrency limit | Concurrency limit | `job_key` + flags | Workflow ID |
| Superseding (cancel older) | **Yes** (dedupeKey + poll + abort) | Debounce (partial) | No | Debounce (partial) | **`job_key` replace** | Signal workflow |
| Exponential backoff | Yes | Yes | Yes | Yes (per-step) | Yes | Yes (per-activity) |
| DB-persisted cron schedules | **Yes** (CronJob model) | Redis only | Managed | Managed | PostgreSQL | Managed |
| Manual cron trigger | **Yes** (admin API) | Manual job add | SDK/API/UI | Send event | `add_job()` | Start workflow |
| Dashboard | None (Redis and superadmin routes) | BullBoard | Managed UI | Managed UI | None | Managed UI |
| Transaction-aware enqueue | **Yes** (post-tx queue) | N/A (external service) | N/A (external service) | N/A (external service) | **Native** (SQL in tx) | No |
| Graceful shutdown | Yes (30s timeout) | `worker.close()` | Managed | Managed | `runner.stop()` | Managed |

### The gap no one fills
Transaction-aware job enqueueing is the most underappreciated feature. Most teams discover this need via intermittent "record not found" errors in job handlers — the job fires before the transaction commits. Graphile Worker solves it natively because jobs live in the same Postgres; Rails 8.2 + Sidekiq solves it via `after_commit`. External services (Trigger.dev, Inngest, etc.) don't *try* to solve this — they're a separate system, and the cure is your own outbox pattern. The template's `db.onCommit()` brings the in-process version to the BullMQ + Prisma + Bun stack.

### Honest assessment
The three job patterns are well-engineered. The superseding pattern (poll Redis every 500ms for abort signal) is pragmatic but not instant — there's up to 500ms latency before a superseded job notices. Graphile Worker would eliminate the need for Redis entirely but trades throughput (~10K/sec vs BullMQ's ~50K). The CronJob model with admin API for manual triggering is a genuine convenience that no managed service handles this cleanly.

---

## 5. Webhooks

### What the template provides
Event-driven webhook subscriptions scoped to org/space, RSA-SHA256 signing, async delivery via background jobs with retries, WebhookEvent tracking with status/response codes/errors, 90-day auto-cleanup, circuit breaker (disables after 5 consecutive failures), superadmin oversight routes, per-model field filtering (ignored fields), no-op update detection, false polymorphism support for related model webhook targeting.

### Comparison

| Feature | Template | Svix | Hookdeck | Convoy | Homegrown |
|---------|----------|------|----------|--------|-----------|
| Org/space scoped subscriptions | **Yes** (in-DB) | Needs mapping | No | Needs mapping | Custom |
| Signature verification | RSA-SHA256 | HMAC-SHA256 (Standard Webhooks) | Partial | HMAC-SHA256 | Custom |
| Delivery + retries | Yes (via jobs) | Yes | Yes | Yes | Custom |
| Event tracking (in your DB) | **Yes** | Dashboard only | Dashboard only | Logs | Custom |
| Circuit breaker | **Yes** (5 failures) | Yes | Yes | Yes | Rare |
| No-op update detection | **Yes** | No | No | No | Rare |
| Auto-cleanup (90 days) | **Yes** | Vendor-managed | N/A | Manual | Custom |
| Consumer self-service portal | No | **Yes** | No | Partial | Custom |
| Zero additional infrastructure | **Yes** | No (SaaS) | No (SaaS) | No (separate service) | Yes |
| Transactional consistency | **Yes** (same DB, `db.onCommit()`) | No (separate system) | No | No | Rare |

### Honest assessment
The webhook system is solid for sending. The no-op detection (compares previous vs current after stripping ignored fields) prevents noise. The circuit breaker is a good production pattern. What's missing: consumer-facing self-service portal (Svix's strength), and the signing uses RSA-SHA256 rather than the emerging Standard Webhooks spec (HMAC-SHA256 with `whsec_` prefix). The system can use any sending service as a backend — Svix could sit behind it for delivery if needed.

---

## 6. Field-Level Encryption

### What the template provides
AES-256-GCM encryption engine with registry pattern for auto-discovery, per-field version tracking for targeted rotation, type-safe generics, AAD (Additional Authenticated Data) binding ciphertext to immutable record fields, idempotent rotation with preconditions preventing double-encryption, dual-key zero-downtime rotation (current + previous), CI validation blocking version gaps or downgrades, automated rotation via background job.

### Comparison

| Feature | Template | Vault Transit | AWS/GCP KMS | prisma-field-encryption | Homegrown |
|---------|----------|---------------|-------------|-------------------------|-----------|
| AES-256-GCM | Yes | Yes (default) | Via envelope encryption | AES-256-CBC | Usually |
| Auto-discovery / registry | **Yes** | No | No | Yes (annotations) | No |
| Per-field version tracking | **Yes** | No (key-level only) | No | No | Rarely |
| AAD binding to record | **Yes** | No | No | No | Rarely |
| Dual-key zero-downtime rotation | **Yes** | Partial (rewrap) | No | Partial | Rarely |
| CI validation (version gaps) | **Yes** | No | No | No | No |
| Idempotent rotation with preconditions | **Yes** | No | No | No | No |
| No external dependency | **Yes** | No (Vault cluster) | No (cloud API) | Yes | Yes |

### The gap no one fills
Per-field version tracking combined with AAD binding doesn't exist in any off-the-shelf solution. Vault Transit versions keys globally — it can't tell you "field X on record Y is still on encryption version 2." The template can query for exactly those records and rotate them specifically. AAD binding prevents ciphertext transplant attacks (copying an encrypted value from one record to another).

### Honest assessment
The encryption engine is production-grade. AAD binding (preventing ciphertext transplant between records) is a security feature most homegrown encryption layers skip. The CI validation preventing version gaps is defensive engineering that catches deployment mistakes before they cause data loss. Currently used for `AuthProvider` secrets, `Jwks` private keys, and `TwoFactor` TOTP secrets — the pattern is ready for any sensitive field. The remaining gap is operational: KMS-wrapped keys, admin visibility into key ages, and rotation history UI (ticket FEAT-013).

---

## 7. API Framework & Routing

### What the template provides
Hono with declarative route templates (`readRoute`, `createRoute`, `updateRoute`, `deleteRoute`, `actionRoute`) that auto-generate OpenAPI 3.1 specs, permission/credential checks, and type-safe SDK code. File-based route auto-registration. `makeController()` factory with schema-validated responses. `makeError()` factory with guidance text and field-level validation. Pseudo-GraphQL filtering with bracket notation (`searchFields[...]`) supporting scalar, relation, JSON, and same-model `[@]` field-reference operators. Cursor and offset pagination. Resource context middleware with `?lookup=` for arbitrary field lookup. Request-scoped AppEnv. Batch API with four execution strategies and result interpolation.

### Comparison

| Feature | Template | Hono (raw) | Express | Fastify | NestJS | tRPC |
|---------|----------|------------|---------|---------|--------|------|
| Route templates with auto-OpenAPI | **Yes** | Manual | Manual | JSON Schema | Swagger decorators | No OpenAPI |
| File-based route auto-registration | **Yes** | Community lib | No | No | Module system | No |
| Response validation against schema | **Yes** (throws 500) | No | No | Serialization only | Interceptors | Type-safe (no runtime) |
| Structured error guidance | **Yes** (per-error-code) | No | No | No | Exception filters | No |
| Bracket notation filtering | **Yes** (scalar, relation, JSON, `[@]` field refs) | No | No | No | No | No |
| Batch API with interpolation | **Yes** (4 strategies) | No | No | No | No | No |
| Resource context middleware | **Yes** (auto-load + `?lookup=`) | No | No | No | Pipes | No |

### The bracket query system
The template's pseudo-GraphQL filtering deserves special attention:

```
?searchFields[user][name][contains]=john
?searchFields[price][gte]=100
?searchFields[tags][some][name]=urgent
```

Scalar operators (`contains`, `equals`, `in`, `notIn`, `lt`, `lte`, `gt`, `gte`, `startsWith`, `endsWith`, `not`), relation operators (`some`, `every`, `none`, `is`, `isNot`), JSON filter operators, and same-model `[@]` field references — all driven by one `fieldFilterCapability` map and validated against declared `searchableFields`.

**This is not a GraphQL alternative — it's better than GraphQL for most SaaS use cases.** GraphQL queries are POST request bodies. They are not in the URL, cannot be shared as links, cannot be bookmarked, and are not human-readable in logs or network tools. Bracket query state lives entirely in the URL — a filtered, sorted, paginated dashboard view can be shared as a link, bookmarked, deep-linked from an email, and replayed exactly. For a SaaS product where users navigate filtered data views, that matters every day. GraphQL's advantages (colocated queries, field-level selection) apply to product UIs fetching nested data; they don't apply to admin dashboards, list views, or any context where the query is driven by user-controlled filters.

No other REST framework provides this depth of flexible URL-native querying.

### The batch API
Four execution strategies — `transactionAll`, `transactionPerRound`, `allowFailures`, `failOnRound` — with result interpolation (`<<0.0.data.id>>` references output from previous rounds). Most batch APIs (Google, Facebook, Microsoft 365) offer at most two modes (atomic vs non-atomic). The template's four strategies plus interpolation are ahead of industry standard.

The real problem this solves isn't round trips — it's the code people write to avoid them. Without a batching primitive, teams collapse multiple operations into fat multi-responsibility endpoints: `createUserAndSendEmailAndUpdateOrgAndNotify()`. These endpoints are untestable, unpredictable, and impossible to reason about. They exist purely to avoid making six calls from the client. The batch API lets you keep endpoints small and atomic — each does one thing — and compose them at the call site instead of inside the handler. That's the architectural benefit. The round trip reduction is a side effect.

### Honest assessment
The API layer is the most opinionated part of the template. The route templates eliminate boilerplate but enforce a specific CRUD-oriented pattern. Teams that need non-CRUD endpoints use `actionRoute`, which is flexible but less structured. The response validation (throwing 500 if your response doesn't match the schema) is strict — some teams may find this too aggressive for development velocity.

---

## 8. Error Handling & Structured Errors

### What the template provides
End-to-end structured error system spanning API to frontend: `makeError()` factory with automatic HTTP status mapping, `AppError` class extending Hono's `HTTPException`, `HTTP_ERROR_MAP` as single source of truth, machine-readable guidance categories (`fixInput`, `tryAgain`, `reauthenticate`, `requestPermission`, `refreshAndRetry`, `contactSupport`) that drive frontend UI behavior, field-level validation error aggregation from Zod, automatic Prisma error classification (P2002 → 409, P2025 → 404), request ID correlation on every error response, Sentry integration for 5xx errors, React `ErrorBoundary` component for render failures, guidance-routed toast system (errors persist until dismissed, success auto-dismisses), response validation that throws 500 if controller output doesn't match declared schema.

### Comparison

| Feature | Template | Next.js | Express | NestJS | Remix | Typical Startup |
|---------|----------|---------|---------|--------|-------|-----------------|
| Structured error body (label + guidance + fieldErrors) | **Yes** (ApiErrorBody) | No standard | No standard | Exception filters | Error boundaries | Ad-hoc JSON |
| Error factory with HTTP map | **Yes** (`makeError()` + HTTP_ERROR_MAP) | No | No | Built-in exceptions | No | `res.status(500).json({...})` |
| Guidance-driven frontend behavior | **Yes** (guidance categories → toast actions) | No | No | No | No | No |
| Field-level validation errors | **Yes** (Zod → fieldErrors map) | Server Actions (partial) | express-validator | class-validator pipes | Zod (manual) | Inconsistent |
| Request ID on every error | **Yes** (UUID, header + body) | No | No | Interceptor (manual) | No | Rare |
| Prisma error classification | **Yes** (P2002→409, P2025→404) | No | No | No | No | Generic 500 |
| Response validation (schema enforcement) | **Yes** (throws 500 on mismatch) | No | No | Interceptors (opt-in) | No | No |
| React error boundary | **Yes** | **Yes** (built-in) | N/A | N/A | **Yes** (built-in) | Sometimes |
| Error monitoring (Sentry) | **Yes** (5xx auto-capture) | Manual | Manual | Manual | Manual | Sometimes |
| Toast with contextual actions | **Yes** (login button, refresh, contact support) | No | N/A | N/A | No | Rare |

### The gap no one fills
No framework provides a unified error contract that flows from API to frontend with machine-readable guidance driving UI behavior. Most teams build error handling ad-hoc: a mix of try/catch, generic toasts, and inconsistent JSON shapes. The template's `HTTP_ERROR_MAP` → `makeError()` → `ApiErrorBody` → guidance-routed toast pipeline ensures every error, from validation to server failure, produces a consistent, actionable user experience.

### Honest assessment
The error system is comprehensive for its scope. The guidance categories cover the common recovery patterns well. Response validation (throwing 500 when controller output doesn't match the declared schema) is strict but catches contract violations before they reach users. Field-level validation errors only surface for Zod 422 responses — other error types carry only the message. No automatic retry with exponential backoff on the frontend (React Query handles 1 retry by default).

---

## 9. Event System

### What the template provides
Persistent, transaction-aware application events (`emitAppEvent` / `emitAppEvents`): captures actor context, writes `AppEvent` rows to Postgres, defers post-commit side effects via `db.onCommit()`, and isolates observation, email handoffs, WebSocket refetch/stream-append handoffs, and callbacks via `db.parallel(..., { resolution: 'allSettled' })`. Durable delivery (email, webhooks) fans out through BullMQ jobs.

### Comparison

| Feature | Template | EventEmitter (Node) | EventEmitter2 | RxJS | Inngest | Trigger.dev | Typical Startup |
|---------|----------|---------------------|---------------|------|---------|-------------|-----------------|
| Transaction-aware emission | **Yes** (`db.onCommit()`) | No | No | No | No | No | No |
| Persistent event log | **Yes** (`AppEvent` table) | No | No | No | **Yes** | **Yes** | Custom |
| Typed handoffs (WebSocket, email, callbacks) | **Yes** | No | No | No | Workflows | Workflows | Custom |
| Typed event payloads with actor context | **Yes** | No | No | **Yes** | **Yes** | **Yes** | Rarely |
| Handler isolation (`allSettled`) | **Yes** | No | No | Partial | Managed | Managed | Rarely |
| Zero external event infrastructure | **Yes** (Postgres + Redis) | **Yes** | **Yes** | **Yes** | No (SaaS) | No (SaaS) | Yes |

### The gap no one fills
Transaction-aware event emission is the key differentiator. When a mutation creates a record inside a transaction, side effects (cache invalidation, WebSocket broadcast, email planning, webhook delivery) only fire after the transaction commits — while the `AppEvent` record itself shares the database's actor and request context. No in-process event library does this, and moving to a managed event system (Inngest, Trigger.dev) adds infrastructure and loses the single-database advantage.

### Honest assessment
`AppEvent` gives you a durable audit trail of domain events in Postgres while keeping dispatch simple and fast in-process, delegating retried delivery (emails, webhooks) to BullMQ. Replay tooling and multi-step workflow orchestration remain separate roadmap work (`FEAT-012`), which keeps the core event primitive lean.

---

## 10. Email System

### What the template provides
Database-driven templates with MJML rendering, reusable nested components via `{{component:slug}}` references, owner-scoped lenses (sender, recipient, data, system) governing tokens, rules, loops, and runtime projection, conditional blocks using json-rules (`{{#if rule={...}}}...{{/if}}`), `RuleReference` health tracking and degradation, multi-tier ownership cascade (default/admin → org → space → member), multi-language support with locale fallback, communication categories and contact preferences, preflight validation, and durable delivery via `planEmailDeliveries` → `CommunicationLog` → `deliverEmail` (Resend and console clients).

### Comparison

| Feature | Template | Resend + React Email | SendGrid | Postmark | Homegrown |
|---------|----------|---------------------|----------|----------|-----------|
| Database-driven templates | **Yes** | No (code-first) | Dashboard-stored | Dashboard-stored | Custom |
| Component composition | **Yes** (`{{component:slug}}`) | React components (code) | No | No | Rarely |
| Multi-tier ownership cascade | **Yes** (default/admin/org/space/member) | No | No | No | No |
| Multi-language + fallback | **Yes** | Community pattern | No | No | Custom |
| Conditional blocks (json-rules) + lenses | **Yes** | JSX conditionals | Handlebars `{{#if}}` | Mustachio | Custom |
| Communication categories & preferences | **Yes** (system/promotional + opt-out) | No | Partial | Message streams | Custom |
| MJML cross-client rendering | **Yes** | React Email (less tested) | Raw HTML | Raw HTML | Custom |
| Runtime template editing (no deploy) | **Yes** | No | Yes (dashboard) | Yes (dashboard) | Custom |
| White-labeling per tenant | **Yes** (org/space overrides) | No | No | No | Rare |

### Honest assessment
The email backend architecture is ahead of most growth-stage companies: multi-tier ownership overrides, lens-clamped json-rules conditionals, preflight checks, `RuleReference` health tracking, and durable `CommunicationLog` delivery via Resend are all shipped. What's still being finished is the visual template authoring editor (`COMM-001`).

---

## 11. WebSocket Infrastructure

### What the template provides
Native Bun WebSocket with Hono integration, message-based authentication through the HTTP identity route and route-probed subscription authorization (with periodic 45s re-authorization and immediate drops on access changes), typed WebSocket data streams (`defineStream`: subscribe-before-snapshot with held appends, Redis sequence claiming, full local stream resync on pub/sub reconnect, and closing with 1013 on dropped frames), Redis pub/sub for horizontal scaling across server instances with local fallback, graceful shutdown with reconnect messages, keepalive timeout with stale connection cleanup, and app-event integration (refetch hints and typed stream appends).

### Comparison

| Feature | Template | Socket.io | Pusher | Ably | Supabase Realtime |
|---------|----------|-----------|--------|------|-------------------|
| Performance | ~611K msgs/sec (Bun native) | Lower (abstraction overhead) | Managed | Managed | 224K msgs/sec |
| Horizontal scaling | Redis pub/sub | Redis adapter | Managed | Managed | Managed |
| Channel subscriptions | Yes | Rooms + namespaces | Channels | Channels | Channels |
| Auth | Authenticate frame + route-probed subscription | Middleware | App key + auth endpoint | Token-based | JWT |
| Auto-reconnect | Client-side | **Built-in** | **Built-in** | **Built-in** | **Built-in** |
| Graceful shutdown | Yes (reconnect msg) | Via adapter | Managed | Managed | Managed |
| Event system integration | **Yes** (auto-broadcast) | Manual | Manual | Manual | DB-driven |
| Zero vendor lock-in | **Yes** | Yes | No | No | Partial |
| Zero additional cost | **Yes** | Yes | Per-message pricing | Per-message pricing | Per-connection pricing |

### Honest assessment
The WebSocket layer goes well beyond basic pub/sub: subscribe-before-snapshot with held appends, Redis sequence claiming, full resync on pub/sub reconnect, periodic re-authorization, and app-event integration prevent the silent client drift most startups live with. Domain features like presence channels or typing indicators are intentionally left to apps that need them.

---

## 12. Multi-Tenancy

### What the template provides
Four-context model: Organization → Space with OrganizationUser/SpaceUser join tables. Hierarchical token scoping (User cross-org, Organization all-spaces, Space single-space). Context switching in frontend with auto-navigation and URL sync. Context-aware menu rendering based on permissions. Three separate frontend apps (web, admin, superadmin) sharing UI components.

### Comparison

| Feature | Template | Supabase RLS | Schema-per-tenant | Database-per-tenant (Neon) | NestJS tenancy libs |
|---------|----------|-------------|-------------------|---------------------------|---------------------|
| Tenant hierarchy (Org → Space) | **Yes** (3-tier) | Flat (tenant_id) | Flat | Flat | Flat |
| Hierarchical token scoping | **Yes** | Via JWT claims | Custom | Custom | Custom |
| Frontend context switching | **Yes** (TenantContextSelector + URL sync) | No | No | No | No |
| Permission-aware navigation | **Yes** | Via RLS | Custom | Custom | Custom |
| Cross-org user access | **Yes** (User-scope token) | Custom | Complex | Complex | Custom |
| Isolation mechanism | Application-level (FK filtering) | Database-level (RLS) | Schema-level | Full DB isolation | Varies |

### Honest assessment
The template's multi-tenancy is application-level, not database-level. This is the right choice for most SaaS apps — it's simpler, more flexible, and supports the hierarchical org → space model that schema-per-tenant can't. The trade-off: you're the isolation layer, not the database. A bug that drops `WHERE organizationId = ?` is a data leak. The permission middleware and token scoping mitigate this, but there's no row-level database safety net.

For enterprise customers requiring database-level isolation, a hybrid approach works: application-level for standard tenants, Neon database-per-tenant for enterprise.

---

## 13. Developer Experience

### What the template provides
Turborepo + Bun monorepo (`api`, `web`, `admin`, `superadmin` apps + shared `db`, `permissions`, `shared`, `sdk`, `ui`, `email` packages). Biome for linting/formatting. Bun test runner with sharded parallel DB-backed API execution, Ladle + Playwright story browser tests, and Faker test factories with auto-inferred relationships and touched-table cleanup. OpenAPI SDK auto-generation from route definitions. Prisma + field-map + Zod auto-generation from schema. Route tree generation. Self-tested shell and TypeScript AST CI architecture rules with pass/fail fixtures. Isolated worktree slot scripts (`worktree:create/list/destroy`). Sub-100ms hot reload. Path aliases. React/Ink TUI and non-interactive init scripts for setup and cloud provisioning.

### Comparison

| Feature | Template | Create-T3-App | Nx monorepo | Next.js starter | Typical SaaS boilerplate |
|---------|----------|---------------|-------------|-----------------|--------------------------|
| Full-stack monorepo (apps + shared packages) | **Yes** | Single app | Yes | Single app | Usually single app |
| Linting speed | Biome | ESLint + Prettier | ESLint + Prettier | ESLint | ESLint |
| Test factories with relationship inference | **Yes** | No | No | No | No |
| Smart test cleanup (only modified tables) | **Yes** | No | No | No | Truncate all |
| OpenAPI → SDK auto-generation | **Yes** | tRPC (no OpenAPI) | Manual | Manual | Manual |
| CI architecture rules with pass/fail fixtures | **Yes** | No | Boundary rules | No | No |
| Isolated worktree slots (DBs + buckets + ports) | **Yes** | No | No | No | No |
| Guided infrastructure setup (TUI + agent CLI) | **Yes** | CLI wizard | `nx init` | `create-next-app` | README instructions |
| Code generation pipeline (schema → types → spec → SDK) | **Yes** | Partial (tRPC) | Custom | Manual | No |

### Honest assessment
The DX tooling is comprehensive. The code generation pipeline (Prisma schema → field map & Zod schemas → OpenAPI spec → TypeScript SDK) creates a single source of truth that cascades changes automatically. The test infrastructure — factories with dependency inference, polymorphic guardrails, touched-table cleanup, serialized factories for UI tests, and sharded runs — stays fast and trustworthy as the suite grows. Self-tested AST and shell CI architecture rules lock invariants into CI so regressions cannot slip back in.

The init script is more than a rename tool — it validates prerequisites, configures Infisical secrets, provisions databases and buckets, configures hosting, and handles the pre-launch to migration-mode baseline cutover.

---

## 14. Observability & Infrastructure

### What the template provides
Unified structured logger (`packages/shared/src/logger/logger.ts`) backed by **Pino** in production, staging, and PR environments and **Consola** in local/test for readable terminal output — with AsyncLocalStorage log scopes, request ID correlation, OpenTelemetry `trace_id`/`span_id` injection, and sensitive-field masking. OpenTelemetry with OTLP export and auto-instrumentation of HTTP + Prisma (dynamic imports prevent overhead when disabled). Sentry error reporter adapter for 5xx exceptions. Infisical for secrets management across three environments. Redis with IORedis singleton connections, automatic reconnection, dedicated key namespaces, and separate connections for main/pub-sub/BullMQ. Docker Compose (Postgres, Redis, MinIO) with health checks. Database dump/restore/clone scripts. Environment validation with Zod at startup.

### Comparison

| Feature | Template | Typical startup | Growth-stage | Enterprise |
|---------|----------|-----------------|--------------|------------|
| Structured logging with scopes & masking | **Yes** (Pino in prod, Consola locally) | `console.log` | Pino/Winston | Centralized (ELK/Datadog) |
| Request ID & trace correlation | **Yes** | No | Usually | Yes |
| OpenTelemetry instrumentation | **Yes** (HTTP + Prisma) | No | Partial | Full |
| Secrets management | Infisical (3 envs) | `.env` files | Doppler/Infisical | Vault |
| Redis namespacing | **Yes** | Single flat namespace | Partial | Yes |
| Env validation at startup | **Yes** (Zod) | No | Partial | Yes |
| DB operations (dump/restore/clone) | **Yes** | Manual pg_dump | Custom scripts | Managed |

### Honest assessment
The observability foundation hits the right balance: Pino handles high-throughput structured JSON logging in deployed environments with automatic OTel trace correlation and secret masking, while Consola keeps local/test output readable. OpenTelemetry dynamic imports ensure zero overhead when disabled. The remaining work is operational dashboards and alerting (`OTEL-001` / `OTEL-002`).

---

## 15. Middleware & Request Pipeline

### What the template provides
Ordered middleware pipeline: CORS (environment-specific wildcard patterns for preview deploys) → person JWT (signature + `jwtVersion` check) → token auth (SHA-256 lookup with Redis cache) → superadmin spoofing → two-factor session enforcement (`requireTwoFactorSessionMiddleware`) → credential restrictions (`forbid`) → request preparation (`requestId`, fresh `@inixiative/permissions` client, DB scope, batch context cloning) → rate limiting (atomic Redis fixed windows per user/space/org + IP on auth routes) → resource context loading (auto-load by ID with `?lookup=` for alternate fields) → actor/user validation → declared route permission validation (ReBAC traversal with cycle detection) → route handler. Plus a global error handler (Sentry for 5xx) and 404 handler.

### Comparison

| Feature | Template | Express middleware | NestJS guards/pipes | Hono (raw) | Typical Startup |
|---------|----------|-------------------|---------------------|------------|-----------------|
| Defined execution order | **Yes** | User-defined | Lifecycle hooks | User-defined | Ad-hoc, often misordered |
| Batch context isolation (deep clone per sub-request) | **Yes** | No | No | No | No |
| Resource auto-loading with custom lookup fields | **Yes** (`?lookup=slug`) | Manual | Pipes (manual) | Manual | `findById` in every controller |
| Rate limiting (atomic user/space/org + auth IP) | **Yes** | express-rate-limit | @nestjs/throttler | Community | Global rate limit if any |
| Request ID on every request + response header | **Yes** | Manual | Manual | Manual | Sometimes |
| Declared route permissions with ReBAC traversal | **Yes** (enforced by CI rule) | Manual | Custom guards | Manual | `if (user.role)` checks |
| Polymorphic owner permission validation | **Yes** | No | No | No | No |
| Route-level credential restrictions (`forbid`) | **Yes** | Manual | Custom guards | Manual | Rare |
| Graceful shutdown with handler registry | **Yes** | Manual | `onModuleDestroy` | Manual | `process.on('SIGTERM', ...)` |

### Honest assessment
The middleware stack is one of the template's strongest practical features. The defined execution order prevents the class of bugs where auth runs after resource loading, or rate limiting runs before the actor is resolved. Batch context isolation (deep cloning mutable state per sub-request while sharing immutable app metadata) keeps multi-round batch execution safe. Route templates declare their own permission and `forbid` requirements, and a CI rule forbids installing permission or auth middleware by hand.

---

## 16. Shared Utilities & Cross-Cutting Concerns

### What the template provides
`runAllWithConcurrencyLimit()` concurrency limiter with typed limits (`concurrencyLimits`), environment detection with type guards, `cn()` for Tailwind class merging, URL search param utilities (parse, pick, read, build), Pino/Consola logger with AsyncLocalStorage scope injection and sensitive-field masking, false polymorphism registry (`PolymorphismRegistry`) with axis-based validation, automatic test tracker (`cleanupTouchedTables()` wiping only Prisma-hooked touched tables), and Faker test factories with auto-inferred relationships and `__serialize()`.

### Why this matters

Most of these utilities seem small in isolation. Together, they eliminate entire categories of bugs:

| Utility | What it prevents |
|---------|------------------|
| `runAllWithConcurrencyLimit()` with typed limits | Database connection exhaustion from unbounded parallel queries |
| Environment type guards | `if (process.env.NODE_ENV === 'prodution')` typos (compile-time catch) |
| Logger with ALS scope injection & masking | Unattributed logs and accidental secret leaks in logs |
| Test tracker + `cleanupTouchedTables()` | Slow test suites from truncating all tables (only cleans modified ones) |
| Factories with relationship inference | Repetitive test setup boilerplate and impossible polymorphic fixtures |
| False polymorphism registry | Invalid FK combinations at runtime (Token owned by User but with spaceId set) |
| Immutable field auto-inference from FKs | Accidental FK reassignment (moving a space to a different org) |

### Honest assessment
These are the "invisible infrastructure" pieces that separate a maintained codebase from a fragile one. None of them are individually impressive. All of them together mean that a new developer joining the project has guardrails against the most common classes of bugs — without reading a single line of documentation.

---

## 17. Frontend Architecture

### What the template provides
React 19 + Vite 8 + TanStack Router (file-based, type-safe) + TanStack Query v5 + Zustand (modular slices) + Ariakit (`@ariakit/react`) + Tailwind CSS v4. Three frontend apps (`web`, `admin`, `superadmin`) sharing components and pages from `packages/ui`. Declarative navigation with permission-based rendering. Context-aware routing with URL sync. Route guards. Batched query prefetching (`usePrefetchBatchQueries`). Typed editor registry (`useEditor` + `editors` slice) reconciling in-flight saves with secret guard. Optimistic mutations with rollback. WebSocket-driven cache invalidation (`useApiWebsocket`) and typed data streams (`useDataStreamSnapshot`). Error guidance categories in global toast system. Auto-generated API SDK. Ladle stories with Playwright + `axe-core` tests.

### In progress (not yet production-grade)
- **Additional form controls** — core primitives (`Input`, `Checkbox`, `Select`, `SearchableSelect`, `PasswordInput`, `SlugInput`, `FormErrorAlert`) are built; additional controls (radio, switch, date picker) continue to be added as needed
- **Specialized editors & browsers** — visual email builder, segment rule editor, and file browser UI are under active development
- **`useApplySpaceThemeCssVariables`** — returns placeholder values until per-space theme settings are wired
- **Full app E2E suite** — Ladle/Playwright story tests exist; full multi-page app E2E coverage (`TEST-001`) is still growing

Treat the comparison table below as covering the architectural shape, not feature parity with finished SaaS apps.

### Comparison

| Feature | Template | Next.js starter | Create-T3-App | Typical SaaS boilerplate |
|---------|----------|-----------------|---------------|--------------------------|
| Type-safe file-based routing | **Yes** (TanStack Router) | App Router | tRPC | React Router |
| Permission-gated navigation | **Yes** (declarative) | Manual | Manual | Manual |
| Context switching (org/space) | **Yes** (URL-synced) | Manual | Manual | Manual |
| Typed editor registry + secret guard | **Yes** (`useEditor`) | No | No | No |
| Optimistic mutations with rollback | **Yes** | Manual | Manual | Manual |
| WebSocket cache invalidation & data streams | **Yes** (`useApiWebsocket`, `useDataStreamSnapshot`) | No | No | No |
| Batched page prefetching | **Yes** (`usePrefetchBatchQueries`) | No | No | No |
| Shared pages across apps | **Yes** (`packages/ui`) | N/A (single app) | N/A | No |
| Error guidance in toasts | **Yes** | No | No | No |
| Multiple admin frontends | **Yes** (`web` + `admin` + `superadmin`) | No | No | Rare |

### Zustand store slices

Most SaaS apps use a single global store or scatter state across dozens of React contexts. The template's modular slices keep cross-cutting state isolated and testable:

| Slice | Manages | Key non-trivial pattern |
|-------|---------|------------------------|
| **Auth** | User, orgs, spaces, tokens, spoof mode | Multi-step hydration, cascading logout (clears permissions + tenant + authenticated query cache), embed mode for iframes |
| **Editors** | Active record editors, dirty drafts, in-flight save reconciliation | Typed against SDK/Prisma models, prevents losing edits during in-flight saves, blocks secrets from client editor state |
| **Navigation** | Router function, nav config, route match, active flow | Search param preservation policies (context, spoof, flow) for multi-tenant URL management |
| **Permissions** | `@inixiative/permissions` client with RBAC/ABAC/ReBAC | Mirrors backend permission logic — superadmin bypass, org/space roles, entitlements |
| **QueryClient & WebSocket** | TanStack Query client, global error handler, live WebSocket subscriptions | Guidance-based error routing (maps API `guidance` to toast actions) and live channel refetch/stream plumbing |
| **Tenant** | Active context (public/user/org/space) + page metadata | Context switching with validation against auth state, breadcrumb label generation |
| **UI** | Theme, loading, app branding from env vars | System theme detection, localStorage persistence |

### Custom hooks

| Hook | What it does | Why it matters |
|------|-------------|----------------|
| **useSyncTenantContextWithUrlAndAuthorizeRoute** | Syncs URL params ↔ tenant context ↔ permissions | The backbone of multi-tenant routing — validates access, auto-redirects on context change |
| **useEditor** | Manages typed record editing with in-flight save reconciliation | Prevents dropped keystrokes during saves and enforces the client-side secret guard |
| **usePaginatedData / useInfiniteData** | Manages search, filter, sort, pagination, and scroll restoration | Driven by `queryCapabilitiesFromOpenApi` so every list view gets consistent filtering and back-navigation |
| **usePrefetchBatchQueries** | Batches a page's reads into one `POST /api/v1/batch/execute` | Keeps individual TanStack Query cache entries and fallback fetches while cutting initial round trips |
| **useOptimisticMutation** | Three-phase optimistic updates (snapshot → update → rollback or settle) | Generic pattern wrapping TanStack mutations with proper cache management |
| **useApiWebsocket** | Connects authenticated WebSocket and refetches subscribed query families | Real-time cache invalidation across tabs and users without manual wiring |
| **useDataStreamSnapshot / useDataStreamMessageListener** | Subscribes to typed WebSocket data streams with exhaustive reducers | Keeps live list/record streams consistent across reconnects and appends |
| **useValidateUniqueness** | Async field uniqueness validation with debounce | Calls API with `?lookup=field`, handles 404 as "available" |
| **useApplySpaceThemeCssVariables** | Applies per-space CSS custom properties (`--space-*`) | White-labeling hook scaffold for per-space branding |
| **useBreadcrumbs / useDocumentTitleAndDescription** | Context-aware breadcrumbs, tab titles, and meta descriptions | Resolves titles and trails dynamically against tenant context |
| **useAuthStrategy / useAuthProviders** | Embed vs. login mode and org/platform auth provider discovery | Supports iframe embedding and org-specific OAuth/SSO buttons |
| **useApplyThemeClassToDocument / useThemePersistence** | Dark/light/system theme sync to DOM and localStorage | Respects `prefers-color-scheme` and persists user choice |
| **useMediaQuery / useDebounce / useSectionHash** | Responsive queries, debouncing, and deep-linked section scrolling | Clean, tested primitives reused across all apps |

### Shared pages across apps

The template ships three frontend apps (`web`, `admin`, `superadmin`) that compose shared pages from `packages/ui/src/pages/`:

Authentication & security (`HomePage`, `LoginPage`, `SignUpPage`, `AuthCallbackPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `TwoFactorPage`); organizations, spaces, members & invitations (`OrganizationsPage`, `OrganizationProfilePage`, `OrganizationUsersPage`, `OrganizationSpacesPage`, `OrganizationAuthProvidersPage`, `OrganizationSentInvitationsPage`, `UserReceivedInvitationsPage`, `SpaceProfilePage`, space inquiry/transfer pages); projects & integrations (`ProjectsPage`, `ProjectDetailPage`, `IntegrationsPage`, `IntegrationFamiliesPage`, `IntegrationFamilyPage`); settings, tokens, webhooks, inquiries, segments & email (`SettingsPage`, `TokensPage`, `WebhooksPage`, `InquiriesPage`, `AdminInquiriesPage`, `SegmentsPage`, `EmailTemplatesPage`, `EmailComponentsPage`, `EmailLogPage`, `ProfilePage`, `UserProfilePage`).

### Honest assessment
The frontend architecture aligns with modern SPA consensus: Vite for dashboards behind auth, Zustand for client state, TanStack Query for server state, TanStack Router for type-safe routing, and Ariakit + Tailwind CSS v4 for accessible unstyled primitives (with Radix explicitly banned by CI). The template adds real structural value on top: the typed editor registry with secret guard, guidance-based error routing, batched query prefetching, WebSocket data streams and refetch invalidation, and shared pages across three apps.

---

## Summary: Where the Template Stands

### Features no alternative provides

| Feature | Why it's unique |
|---------|----------------|
| Transaction-aware hooks with rollback | No ORM fires hooks inside transactions that roll back with them |
| Post-commit side effects (`db.onCommit()`) | Only Sequelize has native `afterCommit`; no ORM combines this with transaction-aware hooks |
| Ordered mutation lifecycle (rules → immutable fields → write → cache → webhooks) | No framework provides a declarative hook pipeline with ordered execution inside transactions |
| Automatic soft-delete scoping + topological cascades + `deleteImpact` preview | Solves the entire soft-delete problem class instead of patching `deletedAt: null` per endpoint |
| json-rules → Prisma/SQL from single AST | Write a rule once, evaluate at runtime, query the database, or generate raw SQL |
| Per-field encryption versioning + AAD binding | No encryption service tracks versions per-field per-record with ciphertext binding |
| Hierarchical token scopes (User/Org/Space) | No auth service provides three-tier token scoping |
| Guidance-driven error pipeline (API → toast with contextual actions) | No framework maps structured error guidance to frontend UI behavior end-to-end |
| Transaction-aware persistent app events | Defers side effects until commit while logging `AppEvent` rows with actor context |
| Batch API with 4 strategies + interpolation | Industry standard is 2 strategies with no interpolation |
| Bracket query (pseudo-GraphQL over REST) | URL-native filtering with scalar, relation, JSON, and `[@]` field-reference operators |
| Multi-tier email template ownership cascade | Supports default/admin → org → space → member overrides with lens-clamped json-rules |
| Cross-system transactional consistency | Everything in one DB means permissions + jobs + webhooks + email in one transaction |

### Where the template matches best-in-class

| System | Comparable to |
|--------|--------------|
| Auth foundation | BetterAuth + stateless ES256 JWTs + TOTP/Passkeys/step-up (self-hosted alternative to Clerk/Auth0) |
| Permissions | `@inixiative/permissions` on your own rows (no tuple store; reflection to Prisma; tenant-authored rules; grantor-checked delegation) |
| Job queue | BullMQ with singleton/superseding/staged jobs, lanes, outbox, and rolling caches |
| Error handling | Structured error pipeline (ahead of most frameworks' ad-hoc approach) |
| Event system | Transaction-aware persistent `AppEvent` log with isolated handoffs |
| WebSocket | Native Bun + Redis pub/sub + subscribe-before-snapshot data streams |
| Middleware | Ordered pipeline with route-declared permissions, `forbid`, and batch isolation |
| Frontend stack | React 19 + Vite + TanStack + Ariakit + modular Zustand slices + typed editor registry |
| DX tooling | Turborepo + Biome + Bun + Faker test factories + worktree slots + self-tested CI architecture rules |

### Where the template has room to grow

| Area | Current state | Path forward |
|------|---------------|--------------|
| Self-serve SSO portal | Per-org config exists; no customer self-serve wizard | WorkOS-style customer admin portal (`AUTH-001`) |
| App-level E2E tests | Ladle/Playwright story tests exist | Full multi-page Playwright suite (`TEST-001`) |
| Webhook signing | RSA-SHA256 | Standard Webhooks spec (HMAC-SHA256) |
| Email authoring | Backend delivery, preflight, lenses, and template/component APIs shipped | Visual email builder (`COMM-001`) |
| File management | Uploads, downloads, versioning, sharing, and Pass 1 resource bindings shipped | Copy-on-revoke/sweeper (`FEAT-030`) and file browser UI (`FEAT-032`) |
| Payments | [Billing infrastructure in review](https://github.com/inixiative/template/pull/329) | Provider-hosted checkout, payouts, and ledger (`FIN-001`) |
| Observability dashboards | Pino + OTel + Sentry instrumentation shipped | Dashboards and superadmin alerts (`OTEL-001` / `OTEL-002`) |
| Frontend error boundary | Basic implementation | Route-level boundaries with recovery UI |
