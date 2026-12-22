# Aron's Kanban Board

```mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://github.com/yourorg/template/blob/main/tickets/#TICKET#'
---
kanban
  Todo
    BRAND-002-email-template-governance-business-plan
    INFRA-002-rules-builder
    INFRA-013-source-map-importer
    INFRA-014-source-primitive
    INFRA-015-bridge-registry
    INFRA-016-lens-serialization-by-ref
    INFRA-028-lens-prose-decorator
    INFRA-018-lens-builder
    INFRA-012-typed-prisma-results
    INFRA-021-jobs-overflow-buffer
    DEV-004-prisma-map-doc-comment-tags
    FEAT-002-notes-system
    FEAT-003-feature-flags
    FEAT-022-feature-flag-inheritance
    FEAT-020-custom-fields-eav
    FEAT-004-ai-providers
    FEAT-009-file-management
    FEAT-011-dates-timezones
    COMM-001-email-system
    FEAT-008-permissions-builder
    API-004-route-exposure-tags
    AUTH-015-list-access-down-a-tree
  In Progress
    INFRA-027-rate-limiter-atomicity-fail-open-scopes
    INFRA-029-preset-facet-knobs
    AUTH-002-unified-auth-system
    INFRA-004-websockets
    INFRA-017-builder-surface
    INFRA-001-init-script
    INFRA-011-railway-buckets
    TEST-001-e2e-architecture
  Review
    INFRA-030-reference-registry
    FEAT-021-segments
  Done
    AUTH-005-websocket-permission-change-interruption
    FEAT-027-status-changes-as-transitions
    DB-006-compiled-wheres-compose-through-the-fold
    DB-003-endpoint-decides-soft-delete-visibility
    INFRA-031-jobs-lane-and-lock-port-from-zealot
    DEV-003-code-annotations-and-sitemap
    FE-002-navigation-refactoring
    FEAT-001-inquiry-system
```

## Tickets

### 🆕 Todo

**Product:**
- [BRAND-002: Email Template Governance — Business Plan](./BRAND-002-email-template-governance-business-plan.md) ⭐ - Stopgap SaaS launch plan (lens-gated template builder + API); sequences INFRA-002, INFRA-011, FEAT-009, COMM-001 + net-new billing/themes/builder

**Permissions / lifecycle:**
- [AUTH-015: List access down a tree](./AUTH-015-list-access-down-a-tree.md) - List what someone can reach through nested folders or groups: start where they hold access and walk down

**Infrastructure:**
- [INFRA-002: Rules Builder](./INFRA-002-rules-builder.md) ⭐ - Visual rules builder (rules-builder repo)
- [INFRA-012: Typed Prisma Results](./INFRA-012-typed-prisma-results-with-zod-json-registry.md) - Branded IDs + zod JSON typing via Prisma `$extends`
- [API-004: Route exposure tags](./API-004-route-exposure-tags.md) - Which surfaces (WebSocket, MCP) may reach a route, and whether its result is per-caller: route tags vs per-surface registries
- [INFRA-021: Jobs Overflow Buffer](./INFRA-021-jobs-overflow-buffer.md) ⭐ - Durable outbox in front of BullMQ at the `enqueueJob` chokepoint; bounds Redis depth on fan-outs (makeLock singleton refactor landed)

**Rules / Lens Platform** (json-rules + rules-builder):
- [INFRA-017: Builder Surface](./INFRA-017-builder-surface.md) ⭐ - exposedSurface ✅ + serializable projection + describeRule (🚧 in progress)
- [INFRA-016: Lens Serialization by Reference](./INFRA-016-lens-serialization-by-ref.md) - Parallel serializable types (refs not parent objects); liveness for persisted base lenses (seal dropped — server is sole executor)
- [INFRA-023: Serializable Dynamic `where` (context bindings)](./INFRA-023-serializable-dynamic-where-context-bind.md) 🟢 - `{ bind }` value + `resolveLensBindings` (preprocess into lens) + unique-name/`parent:` discipline; core built in json-rules PR #4 (FEAT-004), additive → 2.11
- [INFRA-015: Bridge Registry](./INFRA-015-bridge-registry.md) - Save & reuse bridges across lenses
- [INFRA-014: Source Primitive](./INFRA-014-source-primitive.md) - Formalize sources (hydrated tables) + custom-field tables
- [INFRA-028: Lens Prose Decorator](./INFRA-028-lens-prose-decorator.md) - Static presentation metadata (labels, icons) on the lens for FE + AI; sibling of INFRA-024's dynamic value axis. Placeholder, shape TBD (ZLT-3633)
- [INFRA-013: Source-Map Importer](./INFRA-013-source-map-importer.md) - Non-Prisma schema → FieldMap (in rules-builder)
- [INFRA-018: Lens Builder](./INFRA-018-lens-builder.md) - Compose lens + narrowings (in rules-builder)
- [INFRA-019: json-rules target sharp edges](./INFRA-019-json-rules-target-sharp-edges.md) - Backlog of check-only operators / target asymmetry

**Developer Tooling:**
- [DEV-004: prisma-map doc-comment tags](./DEV-004-prisma-map-doc-comment-tags.md) - `///` tag for self-relation parent direction → factory traversal + hydration tree auto-fill (feature lives in `@inixiative/prisma-map`)

**Features:**
- [FEAT-002: Notes System](./FEAT-002-notes-system.md) - Polymorphic notes (from Carde)
- [FEAT-003: Feature Flags](./FEAT-003-feature-flags.md) ⭐ - Typed values, ordered variant rules over segments, platform + `custom:` owners; rides FEAT-021
- [FEAT-022: Feature Flag Inheritance](./FEAT-022-feature-flag-inheritance.md) - The provider-chain semantics FEAT-003 leaves undefined
- [FEAT-004: AI Providers](./FEAT-004-ai-providers.md) - OpenAI, Anthropic, Gemini (from Zealot)
- [FEAT-009: File Management](./FEAT-009-file-management.md) - S3 uploads, CDN, virus scanning
- [FEAT-011: Dates & Timezones](./FEAT-011-dates-timezones.md) - Timezone handling, recurring events

**Communications:**
- [COMM-001: Email System](./COMM-001-email-system.md) - Complete email (blocked by rules builder)
- [FEAT-008: Permissions Builder](./FEAT-008-permissions-builder.md) - Visual permission editor (blocked by rules builder)
- [FEAT-020: Custom Fields (EAV)](./FEAT-020-custom-fields-eav.md) - the enrichment substrate (definitions / sources / maps / contributions / vocabulary) shipped once, with Zealot's ten lessons written down; INFRA-014 + INFRA-024 build on it

### 📦 Backlog

See [Backlog Board](./kanban-backlog.md) for future enhancements (localization, white labeling, SSO, notifications, financial systems, CI/CD, etc.)

### 🚧 In Progress
- [INFRA-029: Preset Facets with Variables](./INFRA-029-preset-facet-knobs.md) - rules-builder 0.26.1 shipped (`variable` slots on preset facets, builder-shape identity, `FacetCondition`); Zealot pin bump + `presets` side-channel (#1710) retirement pending
- [AUTH-002: Unified Auth System](./AUTH-002-unified-auth-system.md) - Multi-method auth (email/password, OAuth, SSO/SAML)
- [INFRA-004: WebSockets](./INFRA-004-websockets.md) - Infrastructure complete, wiring up event handlers
- [INFRA-017: Builder Surface](./INFRA-017-builder-surface.md) - exposedSurface ✅ + describeRule ✅; serializable projection deferred
- [INFRA-001: Init Script](./INFRA-001-init-script.md) - Setup wizard (`init/` + scripts built)
- [INFRA-011: Railway Buckets](./INFRA-011-railway-buckets.md) - MinIO local + s3 adapter + bucket provisioning built
- [TEST-001: E2E Architecture](./TEST-001-e2e-architecture.md) - `bun run test:pages` opens every page of all three apps; user flows next

### 👀 Review
- [INFRA-030: Reference Registry](./INFRA-030-reference-registry.md) - The rows a rule names, as edges: false-polymorphic `RuleReference` both ends + save-path edge writer in `packages/db` + staleness re-resolve; `branchOnRuleHealth` asks two questions (bindings supplied, rule still valid: lens admits it, named rows live) — ruling 2026-09-10 retired the dynamic arm; email conditionals are the first surface, segments the second; json-rules 2.22.0 `bindOptional`
- [FEAT-021: Segments](./FEAT-021-segments.md) - Zealot's Groups ported onto CustomerRelationship, stacked on INFRA-030: owner = `ProviderModel`, every segment is a rule (static = computed at save, dynamic = continuous, hand-picked = `id in [...]`), lens-driven validation + set/entity reconcile jobs through `branchOnRuleHealth` (degraded, not paused; `ruleIssues` on the owner's reads), Segment → Segment edges, business-event triggers handled by jobs, four membership events (owner + member side), read-many pair on me/user/organization/space, nested Owned/Memberships pages in all three contexts

### ✅ Done

- [AUTH-005: WebSocket Permission Changes](./AUTH-005-websocket-permission-change-interruption.md) - An access change re-authorizes the affected open subscriptions at once; PR #390, GitHub #126
- [FEAT-027: Status and Role Changes as Transitions](./FEAT-027-status-changes-as-transitions.md) - Integration resource status, re-registration and member role through `@inixiative/transitions` 0.9.0; one revive pattern (upsert)
- [DB-006: A rule that matches nobody matches nobody wherever it is composed](./DB-006-compiled-wheres-compose-through-the-fold.md) - compiled wheres compose through json-rules' `andWhere` / `orWhere`; a segment whose rule matched nobody had admitted every customer (Zealot ZLT-5489)
- [DB-003: The endpoint decides soft-delete visibility](./DB-003-endpoint-decides-soft-delete-visibility.md) - Declared superadmin endpoints (the admin router) run unscoped; every other endpoint is live-scoped for every actor, superadmin included (ZLT-5486)
- [INFRA-031: Jobs lane + lock port from Zealot](./archived/INFRA-031-jobs-lane-and-lock-port-from-zealot.md) - makeLock refresh hardening (#104), slow lane as lowest priority + per-worker slot share + per-lane depth budget (matches Zealot #2438), row-state delivery claim
- [DEV-003: Code Annotations & Sitemap](./archived/DEV-003-code-annotations-and-sitemap.md) - atlas code-map (`@atlas` + `MAP.md`) shipped (#50)
- [FEAT-001: Inquiry System](./archived/FEAT-001-inquiry-system.md) - Generic workflow engine for multi-party approval flows
- [FE-002: Navigation Refactoring](./archived/FE-002-navigation-refactoring.md) - Context preservation and navigation cleanup

---

## Quick Stats

- **Total Tickets**: 24
- **Todo**: 14
- **In Progress**: 7
- **Review**: 2
- **Blocked**: 2 (waiting on rules builder)
- **Done**: 5

## Dependency Map

```
INFRA-002 (Rules Builder)
├─> COMM-001 (Email System)
└─> FEAT-008 (Permissions Builder)

INFRA-001 (Init Script)
├─> INFRA-003 (CI/CD)
│   └─> FEAT-007 (White Labeling - DNS)
└─> INFRA-011 (Railway Buckets — Phase 2 provisioning)
    └─> FEAT-009 (File Management)

FEAT-021 (Segments, PR #105)
└─> FEAT-003 (Feature Flags)
    └─> FEAT-022 (Feature Flag Inheritance)
```

---

_Last Updated: 2026-12-22_
