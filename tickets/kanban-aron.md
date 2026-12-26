# Aron's Kanban Board

```mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://github.com/inixiative/template/blob/main/tickets/#TICKET#.md'
---
kanban
  Todo
    BRAND-002-email-template-governance-business-plan
    AUTH-015-list-access-down-a-tree
    INFRA-012-typed-prisma-results-with-zod-json-registry
    API-004-route-exposure-tags
    INFRA-016-lens-serialization-by-ref
    INFRA-023-serializable-dynamic-where-context-bind
    INFRA-015-bridge-registry
    INFRA-014-source-primitive
    INFRA-028-lens-prose-decorator
    INFRA-013-source-map-importer
    INFRA-018-lens-builder
    INFRA-019-json-rules-target-sharp-edges
    DEV-004-prisma-map-doc-comment-tags
    FEAT-002-notes-system
    FEAT-004-ai-providers
    FEAT-011-dates-timezones
    FEAT-008-permissions-builder
    FEAT-020-custom-fields-eav
  In Progress
    COMM-001-email-system
    FEAT-021-segments
    INFRA-002-rules-builder
    INFRA-027-rate-limiter-atomicity-fail-open-scopes
    INFRA-029-preset-facet-knobs
    AUTH-002-unified-auth-system
    INFRA-017-builder-surface
    INFRA-001-init-script
    INFRA-011-railway-buckets
  Deferred
    FEAT-003-feature-flags
    FEAT-022-feature-flag-inheritance
  Review
```

## Tickets

### 🆕 Todo

**Product:**
- [BRAND-002: Email Template Governance — Business Plan](./BRAND-002-email-template-governance-business-plan.md) ⭐ - Stopgap SaaS launch plan (lens-gated template builder + API); sequences INFRA-002, INFRA-011, FEAT-009, COMM-001 + net-new billing/themes/builder

**Permissions / lifecycle:**
- [AUTH-015: List access down a tree](./AUTH-015-list-access-down-a-tree.md) - List what someone can reach through nested folders or groups: start where they hold access and walk down

**Infrastructure:**
- [INFRA-012: Typed Prisma Results](./INFRA-012-typed-prisma-results-with-zod-json-registry.md) - Branded IDs + zod JSON typing via Prisma `$extends`
- [API-004: Route exposure tags](./API-004-route-exposure-tags.md) - Which surfaces (WebSocket, MCP) may reach a route, and whether its result is per-caller: route tags vs per-surface registries

**Rules / Lens Platform** (json-rules + rules-builder):
- [INFRA-016: Lens Serialization by Reference](./INFRA-016-lens-serialization-by-ref.md) - Parallel serializable types (refs not parent objects); liveness for persisted base lenses (seal dropped — server is sole executor)
- [INFRA-023: Serializable Dynamic `where` (context bindings)](./INFRA-023-serializable-dynamic-where-context-bind.md) 🟢 - `{ bind }` value + `resolveLensBindings` (preprocess into lens) + unique-name/`parent:` discipline; core built in json-rules PR #4 (FEAT-004), additive → 2.11
- [INFRA-015: Bridge Registry](./INFRA-015-bridge-registry.md) - Save & reuse bridges across lenses
- [INFRA-014: Source Primitive](./INFRA-014-source-primitive.md) - Formalize sources (hydrated tables) + custom-field tables
- [INFRA-028: Lens Prose Decorator](./INFRA-028-lens-prose-decorator.md) - Static presentation metadata (labels, icons) on the lens for FE + AI; sibling of INFRA-024's dynamic value axis. Placeholder, shape TBD
- [INFRA-013: Source-Map Importer](./INFRA-013-source-map-importer.md) - Non-Prisma schema → FieldMap (in rules-builder)
- [INFRA-018: Lens Builder](./INFRA-018-lens-builder.md) - Compose lens + narrowings (in rules-builder)
- [INFRA-019: json-rules target sharp edges](./INFRA-019-json-rules-target-sharp-edges.md) - Backlog of check-only operators / target asymmetry

**Developer Tooling:**
- [DEV-004: prisma-map doc-comment tags](./DEV-004-prisma-map-doc-comment-tags.md) - `///` tag for self-relation parent direction → factory traversal + hydration tree auto-fill (feature lives in `@inixiative/prisma-map`)

**Features:**
- [FEAT-002: Notes System](./FEAT-002-notes-system.md) - Polymorphic notes (from Carde)
- [FEAT-004: AI Providers](./FEAT-004-ai-providers.md) - OpenAI, Anthropic, Gemini
- [FEAT-011: Dates & Timezones](./FEAT-011-dates-timezones.md) - Timezone handling, recurring events

- [FEAT-008](./FEAT-008-permissions-builder.md) — Visual permission editor using the shared rule renderer.
- [FEAT-020](./FEAT-020-custom-fields-eav.md) — Use the existing typed attributes for custom fields and forms after files and billing.

See the [roadmap](../FEATURES.md#coming-soon-ticketed-roadmap) for product priorities and the [backlog](./kanban-backlog.md) for other tickets.

### 🚧 In Progress
- [COMM-001](./COMM-001-email-system.md) — Build the visual email editor on the template, component and preflight APIs.
- [FEAT-021](./FEAT-021-segments.md) — After custom fields and forms, finish the segment editor and membership screens.
- [INFRA-002](./INFRA-002-rules-builder.md) — The rule renderer shipped. Finish application integration and stories.
- [INFRA-027](./INFRA-027-rate-limiter-atomicity-fail-open-scopes.md) — Rate limiting shipped in #108. Remaining work includes alerting and subscription limits.
- [INFRA-029: Preset Facets with Variables](./INFRA-029-preset-facet-knobs.md) - rules-builder 0.26.1 shipped (`variable` slots on preset facets, builder-shape identity, `FacetCondition`); `presets` side-channel retirement pending
- [AUTH-002: Unified Auth System](./AUTH-002-unified-auth-system.md) - Multi-method auth (email/password, OAuth, SSO/SAML)
- [INFRA-017: Builder Surface](./INFRA-017-builder-surface.md) - exposedSurface ✅ + describeRule ✅; serializable projection deferred
- [INFRA-001: Init Script](./INFRA-001-init-script.md) - Setup wizard (`init/` + scripts built)
- [INFRA-011: Railway Buckets](./INFRA-011-railway-buckets.md) - MinIO local + s3 adapter + bucket provisioning built

### Deferred

- [FEAT-003: Feature Flags](./FEAT-003-feature-flags.md) ⭐ - Typed values, ordered variant rules over segments, platform + `custom:` owners; rides FEAT-021
- [FEAT-022: Feature Flag Inheritance](./FEAT-022-feature-flag-inheritance.md) - The provider-chain semantics FEAT-003 leaves undefined

### 👀 Review

_No tickets currently in review_

## Quick Stats

- **Todo** — 18
- **In Progress** — 9
- **Deferred** — 2
- **Review** — 0

_Last Updated: 2026-12-26_
