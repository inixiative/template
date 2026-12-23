# Backlog Board (Unassigned)

```mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://github.com/yourorg/template/blob/main/tickets/#TICKET#'
---
kanban
  Backlog
    AUTH-006-webhook-tenant-isolation
    AUTH-007-user-one-writer
    FEAT-017-audit-log-hardening-lineage-and-explorer
    FEAT-019-extensible-actor-attribution
    FEAT-016-inquiry-lineage-and-nesting
    FEAT-026-settings-primitive
    FEAT-028-inquiry-lifecycle-as-transitions
    FEAT-037-forms
    FEAT-038-partial-approvals-and-reviewer-reach
    FEAT-039-members-as-customer-relationship-parties
    DB-008-tune-trigram-thresholds
    DB-009-slow-query-outlives-its-request
    DB-010-attribute-gin-check-reads-the-map
    API-001-idempotency-and-safe-retries
    API-003-cursor-pagination-mode
    API-005-route-permission-tags
    API-006-public-vs-private-openapi-and-sdk
    INFRA-006-tenant-isolation-test-matrix
    INFRA-007-data-lifecycle-retention-export-delete
    INFRA-008-disaster-recovery-and-restore-drills
    INFRA-005-platform-baseline-hosting-observability
    OTEL-002-superadmin-alerts
    INFRA-003-cicd
    FE-001-web-tanstack-start-evaluation
    FEAT-006-localization
    FEAT-007-white-labeling
    FEAT-010-addresses
    FEAT-012-notifications
    AUTH-001-sso
    FIN-001-financial-fiat
    FIN-002-financial-web3
    FEAT-013-encryption
    FEAT-014-ai-developer-experience
    FEAT-015-ai-dashboard-generator
    COMM-002-email-validation
    AUTH-003-saml-sso
    INFRA-009-adapter-primitives
    INFRA-020-audit-logs-cold-storage
    INFRA-010-cloudflare-waf-and-asset-serving
    INFRA-033-segment-reconcile-perf-budget
    INFRA-036-clock-sensitive-rule-tick
    INFRA-038-ws-channel-tenancy
    INFRA-040-ws-content-channels
    INFRA-050-signet-kcp-init
    INFRA-051-attribute-json-rules-and-lens-filtering
    DOC-001-scalar-api-docs-ui
    DOC-002-ai-discoverable-api-metadata
    FE-002-editor-slice-pattern
    FE-006-conditional-form-v2
    COMM-009-component-slots-passthrough-children
    COMM-016-per-org-sending-domains
    COMM-017-email-component-crud-and-backend-cleanup
    COMM-018-scheduled-send-digest-fill-rules
    COMM-019-ai-email-authoring
    DEV-005-pr-reader
    DEV-006-adopt-gloss
```

## Tickets

### 📦 Backlog - Future Enhancements

**User Experience:**
- [FEAT-006: Localization](./FEAT-006-localization.md) - i18n support, multi-language
- [FEAT-007: White Labeling](./FEAT-007-white-labeling.md) - Custom domains, DNS hooks, CORS, theming
- [FEAT-010: Addresses](./FEAT-010-addresses.md) - Own model (ruling 10-05); survey the international address standards, libraries and vendors first, then design
- [FEAT-012: Notifications](./FEAT-012-notifications.md) - Novu integration, app-events completion, notification center
- [COMM-002: Email Validation](./COMM-002-email-validation.md) - Email verification API (Bouncer/Emailable) for deliverability

**Communications:**
- [COMM-009: Component Slots](./COMM-009-component-slots-passthrough-children.md) - `{{slot:name}}` passthrough children for wrapper components (not registered/cascading subcomponents); from ZLT-3139
- [COMM-016: Per-org Sending Domains](./COMM-016-per-org-sending-domains.md) - Stub. Each org signs with its own verified domain; port of Zealot's "Per-brand email domains" once its shape settles
- [COMM-017: EmailComponent CRUD & Backend Cleanup](./COMM-017-email-component-crud-and-backend-cleanup.md) - Immediate follow-up PR to #363: direct `EmailComponent` CRUD + inherited-scope dependent validation, hydrated reads, pre-delete impact reads (`DELETE` stays 204), and `validateEmailTemplateSave`
- [COMM-018: Scheduled-Send Digest Fill Rules](./COMM-018-scheduled-send-digest-fill-rules.md) - Stub. Per-list fill rules, preview picks, and `RuleReference` gating for scheduled digest sends (from Zealot ZLT-7232/7233/7257)
- [COMM-019: AI Email Authoring](./COMM-019-ai-email-authoring.md) - Stub. Postponed (keep `template` zero-LLM for now); LLM drafting over `validateEmailTemplateSave` plus zero-LLM `pasteFromAi` prompt builder (from Zealot ZLT-6615/7350/7351/7352)

**Enterprise:**
- [AUTH-001: SSO](./AUTH-001-sso.md) - SAML/OIDC, JIT provisioning, SCIM
- [AUTH-003: SAML SSO](./AUTH-003-saml-sso.md) - SAML 2.0 via BetterAuth SSO plugin (depends on AUTH-002)

**Financial:**
- [FIN-001: Financial - Fiat](./FIN-001-financial-fiat.md) - Stripe alternatives (Paddle, Lemon Squeezy, Adyen)
- [FIN-002: Financial - Web3](./FIN-002-financial-web3.md) - Crypto payments, NFT gating, wallet connect

**Infrastructure / Platform:**
- [INFRA-005: Platform Baseline](./INFRA-005-platform-baseline-hosting-observability.md) - Pick default hosting + DB + observability stack
- [OTEL-002: Superadmin Alerts](./OTEL-002-superadmin-alerts.md) - Signal queries, incident lifecycle, superadmin inbox
- [INFRA-003: CI/CD Pipeline](./INFRA-003-cicd.md) - Decision-first CI/CD baseline, implement after platform selection
- [INFRA-006: Tenant Isolation Test Matrix](./INFRA-006-tenant-isolation-test-matrix.md) - Prove cross-tenant isolation across auth modes
- [INFRA-007: Data Lifecycle](./INFRA-007-data-lifecycle-retention-export-delete.md) - Retention, export, and delete/redaction operations
- [INFRA-008: Disaster Recovery](./INFRA-008-disaster-recovery-and-restore-drills.md) - Backup/restore strategy and restore drills
- [INFRA-009: Adapter Primitives](./INFRA-009-adapter-primitives.md) - Swappable external service pattern (in progress)
- [INFRA-020: Audit Log Cold Storage](./INFRA-020-audit-logs-cold-storage.md) - Ship audit logs to cold storage before hot-deletion
- [INFRA-031: Jobs lane + lock port from Zealot](./archived/INFRA-031-jobs-lane-and-lock-port-from-zealot.md) ✅ - slow lane as lowest priority + per-worker slot share, makeLock refresh fix, row-state claim policy
- [INFRA-046: Cache primitives from Zealot after INFRA-037](./archived/INFRA-046-cache-primitives-from-zealot.md) ✅ - clears cancel in-flight computes, queued marker, abort releases the refresh lock, single-flight under lock/, cache telemetry and options, warm on boot
- [INFRA-047: fetchThroughCache() inside a transaction](./archived/INFRA-047-transaction-cache-overlay.md) ✅ - a per-transaction overlay: reads its own writes, a rollback leaves nothing cached, published at commit behind the generation fence
- [INFRA-048: Lock sets from Zealot ZLT-5949](./archived/INFRA-048-lock-sets-from-zealot.md) ✅ - one token, one heartbeat, one release over many keys; findForUpdate takes one lock set; verify() answers from Redis; the key-lock timeout is a 409
- [INFRA-010: Cloudflare WAF & Asset Serving](./INFRA-010-cloudflare-waf-and-asset-serving.md) - WAF rules, DDoS protection, CDN, init script integration
- [INFRA-033: Segment Reconcile Perf Budget](./INFRA-033-segment-reconcile-perf-budget.md) - Measure DB load of both reconcile rails; set the scale threshold for field-level trigger narrowing
- [INFRA-049: Version Sequence Primitives](./INFRA-049-version-sequence-primitives.md) - generation, sequence and version as named styles in one module, existing callers moved onto it
- [INFRA-050: Signet and KCP-Backed Init Provisioning](./INFRA-050-signet-kcp-init.md) - optional Kingdom Signet / KCP transport for `init/` over shared `@inixiative/infra` drivers; standalone direct token mode stays default
- [INFRA-051: Attribute json-rules Support, Postgres JSONB array_contains, and Paginated Lens Filtering](./INFRA-051-attribute-json-rules-and-lens-filtering.md) - unify `ATTRIBUTE_MODELS` operators with `@inixiative/json-rules` + `filterLens` (including Postgres `GIN` `array_contains` and Zealot-style paginated relation filtering)
- [FEAT-026: Settings Primitive](./FEAT-026-settings-primitive.md) - lightweight false-polymorphic `Setting` model, code-first registry, typed value columns, and `/api/v1/setting/info` discovery for app-owned configuration dials
- [FEAT-028: Inquiry Lifecycle as Transitions](./FEAT-028-inquiry-lifecycle-as-transitions.md) - Inquiry's draft → sent → resolved statuses through `@inixiative/transitions`, after FEAT-027; held on purpose
- [FEAT-037: Forms](./FEAT-037-forms.md) - 4-table tenant-published Forms primitive (`Form`, `FormVersion`, `FormField`, `FormSubmission`) over `ATTRIBUTE_MODELS` (`FEAT-020`) and `Inquiry`; blocked by `FEAT-020` rebase on `ATTRIBUTE_MODELS`
- [FEAT-038: Partial approvals and reviewer reach](./FEAT-038-partial-approvals-and-reviewer-reach.md) - the review screen marks each asked item the reviewer cannot grant, and a resolved inquiry says whether its approval was partial
- [FEAT-039: Members as customer relationship parties](./FEAT-039-members-as-customer-relationship-parties.md) - a membership can be a customer or a provider, and a `requestCustomerRelationship` inquiry is how anyone becomes a party; needs Aron's yes on the shape
- [DB-008: Tune how close a fuzzy match has to be](./DB-008-tune-trigram-thresholds.md) - `fuzzy` keeps Postgres's default cut-off for the MVP; measure real misses before changing them
- [DB-009: A slow query keeps its connection after the request gives up](./DB-009-slow-query-outlives-its-request.md) - nothing limits how long one query runs; measure the slowest legitimate ones before setting a limit
- [DB-010: Read the attribute GIN index from the generated map](./DB-010-attribute-gin-check-reads-the-map.md) - `checkAttributeGinIndex` searches the schema text and refuses two valid forms; the map has the index type now
- [INFRA-036: Clock-Sensitive Rule Tick](./INFRA-036-clock-sensitive-rule-tick.md) - json-rules `clockUnit` with the `clock.finestUnit` engine floor; `Segment.clockUnit` derived at save, `lastComputedAt` on what was computed; one cron row per unit, looking one unit ahead
- [INFRA-038: WS Channel Tenancy](./INFRA-038-ws-channel-tenancy.md) - Tenancy query on channel names + probe-reported tenant, deferred until a route resolves its tenant outside its path
- [INFRA-040: WS Content Channels](./INFRA-040-ws-content-channels.md) - Every delivery is a channel named by content and authorized by its route; drops per-user addressing

**Audit & Compliance:**
- [FEAT-017: Audit Log Hardening, Inquiry Lineage, and Explorer](./FEAT-017-audit-log-hardening-lineage-and-explorer.md) - Durable audit writes, inquiry causality, and admin audit browsing
- [FEAT-019: Extensible Actor Attribution](./FEAT-019-extensible-actor-attribution.md) - actorMeta extension point + on-behalf-of for integration tokens; attribution-only, never authz
- [FEAT-024: Backfilled Audit History](./FEAT-024-backfilled-audit-history.md) - Sketch, discuss before starting: imported, reconstructed and backdated history with provenance

**Security & Encryption:**
- [AUTH-006: Webhook Tenant Isolation](./AUTH-006-webhook-tenant-isolation.md) - High-priority confirmed defect: scope recipients and payloads to the subscription owner's authorized records
- [FEAT-013: Encryption](./FEAT-013-encryption.md) - Key escrow/backup, lifecycle management, feature visibility

**AI Developer Experience:**
- [FEAT-014: AI Developer Experience](./FEAT-014-ai-developer-experience.md) - Skills, rules, agents, MCP servers for AI-native development
- [FEAT-015: AI Dashboard Generator](./FEAT-015-ai-dashboard-generator.md) - Natural language → dashboard from component catalog via json-render

**Inquiry System Extensions:**
- [FEAT-016: Inquiry Lineage & Nesting](./FEAT-016-inquiry-lineage-and-nesting.md) - parentInquiryId, metadata JSON, migration-spawned inquiries, child inquiry resolution

**API Reliability:**
- [API-001: Idempotency and Safe Retries](./API-001-idempotency-and-safe-retries.md) - Prevent duplicate side effects on retried writes
- API-002: Admin Ad-Hoc Filtering - Make admin list routes exempt from requiring `searchableFields`; allow arbitrary field filtering for internal/superadmin use
- [API-003: Cursor Pagination Mode](./API-003-cursor-pagination-mode.md) - Opt-in keyset pagination (signed opaque tokens, no count, write-stable) for feeds/logs/exports; offset stays default
- [API-005: Route permission tags](./API-005-route-permission-tags.md) - A route declares `permission` / `submodelPermission` and the route template runs the check, as Zealot #2859 does; deferred until after #267 and its backport

**Documentation & API Discovery:**
- [DOC-001: Scalar API Docs UI](./DOC-001-scalar-api-docs-ui.md) - Interactive API docs via Scalar, mounted on existing OpenAPI spec
- [DOC-002: AI-Discoverable API Metadata](./DOC-002-ai-discoverable-api-metadata.md) - Page metadata, `.well-known` endpoint, and visible links for AI agent discovery

**Frontend Architecture:**
- [FE-001: TanStack Start Migration (SEO)](./FE-001-web-tanstack-start-evaluation.md) - Migrate `apps/web` to Start with clean runtime boundaries
- [FE-002: Editor Slice Pattern](./FE-002-editor-slice-pattern.md) - `makeEditorSlice` factory for standardized form/model editing state
- [FE-006: Conditional Form v2](./FE-006-conditional-form-v2.md) - Rewrite of inixiative/conditional-form on json-rules + rules-builder; the home for generic FE in-memory filtering

---

## Categorization

### Polish & Scaling
- Localization (global expansion)
- White labeling (reseller/enterprise)
- Addresses (e-commerce, compliance)

### Communication & Engagement
- Notifications (user engagement, retention)
- Email Validation (deliverability, sender reputation)

### Enterprise Features
- SSO (enterprise sales requirement)

### Monetization (Deferred Decision)
- Fiat payments (traditional SaaS)
- Web3 payments (crypto-native SaaS)

---

## Quick Stats

- **Total Backlog Items**: 56
- **Polish**: 3
- **Enterprise**: 2
- **Financial**: 2
- **Communication**: 3
- **Infrastructure**: 10
- **Audit & Compliance**: 1
- **Security & Encryption**: 2
- **AI Developer Experience**: 2
- **Frontend Architecture**: 3
- **Documentation & Discovery**: 2
- **API Reliability**: 2

## Notes

**Why Backlog?**
AUTH-006 is a confirmed isolation defect awaiting assignment and has High priority. It is distinct from the optional enhancements below.

**Developer tooling:**
- [DEV-005: PR reader](./DEV-005-pr-reader.md) - Review tool that groups changed files by atlas concept, hides gloss (toggle before/after per symbol) and replaces test code with an AI summary of the cases; home undecided
- [DEV-006: Adopt gloss](./DEV-006-adopt-gloss.md) - Template under gloss: comments into `.gloss/` (rare one-line `// why:` stays), harvest at commit, a `run-ci-rules.sh` gate with fail fixtures so it can't pass vacuously (ZLT-4530); backport to Kingdom and Tribe

These features are valuable but not critical for MVP or initial production launch. They're typical "v2.0" enhancements that add polish, enterprise appeal, or alternative monetization strategies.

**Prioritization Triggers:**
- **Localization**: When targeting non-English markets
- **White Labeling**: When enterprise/reseller demand exists
- **SSO**: When closing enterprise deals
- **Notifications**: When user engagement metrics drop
- **Financial systems**: When monetization strategy is decided

---

_Last Updated: 2026-12-23_
