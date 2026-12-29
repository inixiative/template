# Shared backlog

The [roadmap](../FEATURES.md#coming-soon-ticketed-roadmap) sets priorities. A listing here does not assign work. See the [archive](./archived/) for completed tickets.

```mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://github.com/inixiative/template/blob/main/tickets/#TICKET#.md'
---
kanban
  Launch priorities
    FEAT-030-resource-bindings-and-lazy-copy
    FEAT-031-artifact-webhooks
    FEAT-032-file-browser-ui
    FEAT-041-profiles-and-settings-across-contexts
    FIN-001-financial-fiat
    FEAT-037-forms
    API-006-public-vs-private-openapi-and-sdk
  CI project
    INFRA-003-cicd
  Backlog
    FEAT-006-localization
    FEAT-007-white-labeling
    COMM-002-email-validation
    COMM-009-component-slots-passthrough-children
    COMM-016-per-org-sending-domains
    COMM-018-scheduled-send-digest-fill-rules
    COMM-019-ai-email-authoring
    AUTH-001-sso
    AUTH-003-saml-sso
    FIN-002-financial-web3
    INFRA-005-platform-baseline-hosting-observability
    OTEL-002-superadmin-alerts
    INFRA-006-tenant-isolation-test-matrix
    INFRA-007-data-lifecycle-retention-export-delete
    INFRA-008-disaster-recovery-and-restore-drills
    INFRA-009-adapter-primitives
    INFRA-020-audit-logs-cold-storage
    INFRA-010-cloudflare-waf-and-asset-serving
    INFRA-033-segment-reconcile-perf-budget
    INFRA-049-version-sequence-primitives
    INFRA-050-signet-kcp-init
    INFRA-051-attribute-json-rules-and-lens-filtering
    FEAT-028-inquiry-lifecycle-as-transitions
    FEAT-038-partial-approvals-and-reviewer-reach
    DB-008-tune-trigram-thresholds
    DB-009-slow-query-outlives-its-request
    INFRA-036-clock-sensitive-rule-tick
    INFRA-038-ws-channel-tenancy
    INFRA-040-ws-content-channels
    FEAT-017-audit-log-hardening-lineage-and-explorer
    FEAT-019-extensible-actor-attribution
    FEAT-024-backfilled-audit-history
    AUTH-006-webhook-tenant-isolation
    FEAT-013-encryption
    FEAT-014-ai-developer-experience
    FEAT-015-ai-dashboard-generator
    FEAT-016-inquiry-lineage-and-nesting
    FEAT-039-members-as-customer-relationship-parties
    API-001-idempotency-and-safe-retries
    API-003-cursor-pagination-mode
    API-005-route-permission-tags
    DOC-001-scalar-api-docs-ui
    DOC-002-ai-discoverable-api-metadata
    FE-001-web-tanstack-start-evaluation
    FE-002-editor-slice-pattern
    FE-006-conditional-form-v2
    FE-007-animation-and-drag-and-drop
    DEV-005-pr-reader
    DEV-006-adopt-gloss
    DEV-007-collapse-hand-assembled-call-sites
  Deferred
    FEAT-010-addresses
    FEAT-012-notifications
  To triage
    AUTH-007-user-one-writer
    AUTH-008-permission-filtered-collections
    AUTH-009-permission-changes-in-batches
    AUTH-010-entitlement-anchors-as-rule-references
    AUTH-011-reach-as-a-condition
    AUTH-012-placing-sided-records
    AUTH-013-role-where-and-role-serialize
    AUTH-014-nested-down-list-walks
    AUTH-016-one-path-to-a-permission-check
    COMM-003-sender-and-communication-log
    COMM-004-contact-ownership-verification
    COMM-005-rebac-targeting-to-prisma
    COMM-006-email-versioning-hardening
    COMM-007-standardize-orgid-denormalization
    COMM-008-email-change-resync-login-contact
    COMM-010-send-governance-matrix
    COMM-011-multi-lens-recipient-resolution
    COMM-012-adhoc-templates-projection-and-lens
    COMM-014-template-variants-and-untombstone
    FE-003-schema-driven-filter-helpers
    FE-004-in-memory-filter-evaluator
    FE-005-persisted-slice-bridge-reverify
    FEAT-018-transitions
    FEAT-023-typed-inquiry-actions
    FEAT-029-settings-pages-and-provider-families
    FEAT-033-transfer-project-inquiry
    FEAT-034-integration-families
    FEAT-035-project-artifacts
    FEAT-036-inquiry-metadata
    INFRA-024-source-queries-richer-option-sets
    INFRA-025-prisma-relative-operations-extension
    INFRA-042-json-rules-source-value-validation
    INFRA-043-json-rules-declared-source-tag
    INFRA-044-lens-source-cache-clears-on-write
    INFRA-045-json-rules-conditionalbind
    INFRA-052-attribute-definition-sources
    INFRA-053-json-rules-toprisma-array-rule-on-an-undeclared-field
    INFRA-054-json-rules-lens-gate-reports-a-null-condition
    INFRA-055-prisma-8
    INFRA-056-stopping-api-finishes-open-requests
    TEST-001-e2e-architecture
```

## Tickets

### Product and engineering work

**Launch priorities**

- [FEAT-030](./FEAT-030-resource-bindings-and-lazy-copy.md) — File bindings, copy-on-revoke and orphan cleanup. [#378](https://github.com/inixiative/template/pull/378) covers the first pass.
- [FEAT-031](./FEAT-031-artifact-webhooks.md) — Artifact webhook events.
- [FEAT-032](./FEAT-032-file-browser-ui.md) — Browse folders, share files and inspect versions.
- [FEAT-041](./FEAT-041-profiles-and-settings-across-contexts.md) — Complete profile editing, theming, account linking, and settings across User, Organization, Space, and member contexts.
- [FIN-001](./FIN-001-financial-fiat.md) — Billing with Polar. [#329](https://github.com/inixiative/template/pull/329) is in review.
- [FEAT-037](./FEAT-037-forms.md) — Published forms depend on the custom field work in FEAT-020.
- [API-006](./API-006-public-vs-private-openapi-and-sdk.md) — Before beta ends, separate public and private API docs and resolve SDK packaging before publication.

The email builder and custom fields are on [Aron's board](./kanban-aron.md).

**CI project**

- [INFRA-003](./INFRA-003-cicd.md) — Decide where checks run, whether PRs get previews and what gates deployment.

**User Experience:**
- [FEAT-006: Localization](./FEAT-006-localization.md) - i18n support, multi-language
- [FEAT-007: White Labeling](./FEAT-007-white-labeling.md) - Custom domains, DNS hooks, CORS, theming
- [COMM-002: Email Validation](./COMM-002-email-validation.md) - Email verification API (Bouncer/Emailable) for deliverability

**Communications:**
- [COMM-009](./COMM-009-component-slots-passthrough-children.md) — Verify nested slots and overrides against the merged component APIs.
- [COMM-016: Per-org Sending Domains](./COMM-016-per-org-sending-domains.md) - Stub. Each org signs with its own verified domain
- [COMM-018: Scheduled-Send Digest Fill Rules](./COMM-018-scheduled-send-digest-fill-rules.md) - Stub. Per-list fill rules, preview picks, and `RuleReference` gating for scheduled digest sends
- [COMM-019: AI Email Authoring](./COMM-019-ai-email-authoring.md) - Stub. Postponed (keep `template` zero-LLM for now); LLM drafting over `validateEmailTemplateSave` plus zero-LLM `pasteFromAi` prompt builder

**Enterprise:**
- [AUTH-001: SSO](./AUTH-001-sso.md) - SAML/OIDC, JIT provisioning, SCIM
- [AUTH-003: SAML SSO](./AUTH-003-saml-sso.md) - SAML 2.0 via BetterAuth SSO plugin (depends on AUTH-002)

**Financial:**
- [FIN-002: Financial - Web3](./FIN-002-financial-web3.md) - Crypto payments, NFT gating, wallet connect

**Infrastructure / Platform:**
- [INFRA-005: Platform Baseline](./INFRA-005-platform-baseline-hosting-observability.md) - Pick default hosting + DB + observability stack
- [OTEL-002: Superadmin Alerts](./OTEL-002-superadmin-alerts.md) - Signal queries, incident lifecycle, superadmin inbox
- [INFRA-006: Tenant Isolation Test Matrix](./INFRA-006-tenant-isolation-test-matrix.md) - Prove cross-tenant isolation across auth modes
- [INFRA-007: Data Lifecycle](./INFRA-007-data-lifecycle-retention-export-delete.md) - Retention, export, and delete/redaction operations
- [INFRA-008: Disaster Recovery](./INFRA-008-disaster-recovery-and-restore-drills.md) - Backup/restore strategy and restore drills
- [INFRA-009: Adapter Primitives](./INFRA-009-adapter-primitives.md) - Swappable external service pattern (in progress)
- [INFRA-020: Audit Log Cold Storage](./INFRA-020-audit-logs-cold-storage.md) - Ship audit logs to cold storage before hot-deletion
- [INFRA-010: Cloudflare WAF & Asset Serving](./INFRA-010-cloudflare-waf-and-asset-serving.md) - WAF rules, DDoS protection, CDN, init script integration
- [INFRA-033: Segment Reconcile Perf Budget](./INFRA-033-segment-reconcile-perf-budget.md) - Measure DB load of both reconcile rails; set the scale threshold for field-level trigger narrowing
- [INFRA-049: Version Sequence Primitives](./INFRA-049-version-sequence-primitives.md) - generation, sequence and version as named styles in one module, existing callers moved onto it
- [INFRA-050: Signet and KCP-Backed Init Provisioning](./INFRA-050-signet-kcp-init.md) - optional Kingdom Signet / KCP transport for `init/` over shared `@inixiative/infra` drivers; standalone direct token mode stays default
- [INFRA-051: Attribute json-rules Support, Postgres JSONB array_contains, and Paginated Lens Filtering](./INFRA-051-attribute-json-rules-and-lens-filtering.md) - unify `ATTRIBUTE_MODELS` operators with `@inixiative/json-rules` + `filterLens` (including Postgres `GIN` `array_contains` and paginated relation filtering)
- [FEAT-028](./FEAT-028-inquiry-lifecycle-as-transitions.md) — Inquiry writes and events are centralized. The transition library migration remains open.
- [FEAT-038: Partial approvals and reviewer reach](./FEAT-038-partial-approvals-and-reviewer-reach.md) - the review screen marks each asked item the reviewer cannot grant, and a resolved inquiry says whether its approval was partial
- [DB-008: Tune how close a fuzzy match has to be](./DB-008-tune-trigram-thresholds.md) - `fuzzy` keeps Postgres's default cut-off for the MVP; measure real misses before changing them
- [DB-009: A slow query keeps its connection after the request gives up](./DB-009-slow-query-outlives-its-request.md) - nothing limits how long one query runs; measure the slowest legitimate ones before setting a limit
- [INFRA-036: Clock-Sensitive Rule Tick](./INFRA-036-clock-sensitive-rule-tick.md) - json-rules `clockUnit` with the `clock.finestUnit` engine floor; `Segment.clockUnit` derived at save, `lastComputedAt` on what was computed; one cron row per unit, looking one unit ahead
- [INFRA-038: WS Channel Tenancy](./INFRA-038-ws-channel-tenancy.md) - Tenancy query on channel names + probe-reported tenant, deferred until a route resolves its tenant outside its path
- [INFRA-040: WS Content Channels](./INFRA-040-ws-content-channels.md) - Every delivery is a channel named by content and authorized by its route; drops per-user addressing

**Audit & Compliance:**
- [FEAT-017: Audit Log Hardening, Inquiry Lineage, and Explorer](./FEAT-017-audit-log-hardening-lineage-and-explorer.md) - Durable audit writes, inquiry causality, and admin audit browsing
- [FEAT-019: Extensible Actor Attribution](./FEAT-019-extensible-actor-attribution.md) - actorMeta extension point + on-behalf-of for integration tokens; attribution-only, never authz
- [FEAT-024: Backfilled Audit History](./FEAT-024-backfilled-audit-history.md) - Sketch, discuss before starting: imported, reconstructed and backdated history with provenance

**Security & Encryption:**
- [AUTH-006](./AUTH-006-webhook-tenant-isolation.md) — Party-scoped webhook delivery shipped in #201. Review inheritance and delivery-time checks.
- [FEAT-013: Encryption](./FEAT-013-encryption.md) - Key escrow/backup, lifecycle management, feature visibility

**AI Developer Experience:**
- [FEAT-014: AI Developer Experience](./FEAT-014-ai-developer-experience.md) - Skills, rules, agents, MCP servers for AI-native development
- [FEAT-015: AI Dashboard Generator](./FEAT-015-ai-dashboard-generator.md) - Natural language → dashboard from component catalog via json-render

**Inquiry System Extensions:**
- [FEAT-016: Inquiry Lineage & Nesting](./FEAT-016-inquiry-lineage-and-nesting.md) - parentInquiryId, metadata JSON, migration-spawned inquiries, child inquiry resolution
- [FEAT-039](./FEAT-039-members-as-customer-relationship-parties.md) — Customer relationship requests and membership as a party remain proposals.

**API Reliability:**
- [API-001: Idempotency and Safe Retries](./API-001-idempotency-and-safe-retries.md) - Prevent duplicate side effects on retried writes
- **Unfiled proposal (formerly listed as API-002)** — Review admin filtering requirements against route permissions and the current lens before deciding whether to open a ticket.
- [API-003](./API-003-cursor-pagination-mode.md) — Cursor pagination shipped. Check the remaining signing and integration test scope.
- [API-005](./API-005-route-permission-tags.md) — Route permissions shipped in #384 and #396. Reconcile the remaining exposure and documentation tasks.

**Documentation & API Discovery:**
- [DOC-001: Scalar API Docs UI](./DOC-001-scalar-api-docs-ui.md) - Interactive API docs via Scalar, mounted on existing OpenAPI spec
- [DOC-002: AI-Discoverable API Metadata](./DOC-002-ai-discoverable-api-metadata.md) - Page metadata, `.well-known` endpoint, and visible links for AI agent discovery

**Frontend Architecture:**
- [FE-001: TanStack Start Migration (SEO)](./FE-001-web-tanstack-start-evaluation.md) - Migrate `apps/web` to Start with clean runtime boundaries
- [FE-002: Editor Slice Pattern](./FE-002-editor-slice-pattern.md) - `makeEditorSlice` factory for standardized form/model editing state
- [FE-006: Conditional Form v2](./FE-006-conditional-form-v2.md) - Rewrite of inixiative/conditional-form on json-rules + rules-builder; the home for generic FE in-memory filtering
- [FE-007: Animation and Drag and Drop](./FE-007-animation-and-drag-and-drop.md) - One animation library and one drag-and-drop library for `packages/ui`, and what the skeleton and dialog work should leave room for

**Developer tooling:**
- [DEV-005: PR reader](./DEV-005-pr-reader.md) - Review tool that groups changed files by atlas concept, hides gloss (toggle before/after per symbol) and replaces test code with an AI summary of the cases; home undecided
- [DEV-006: Adopt gloss](./DEV-006-adopt-gloss.md) - Template under gloss: comments into `.gloss/` (rare one-line `// why:` stays), harvest at commit, a `run-ci-rules.sh` gate with fail fixtures so it can't pass vacuously; backport to Kingdom and Tribe
- [DEV-007: Collapse hand-assembled call sites](./DEV-007-collapse-hand-assembled-call-sites.md) - Per-owner UI query files, `apiQuery` lambdas, untyped hooks and locked reads, two lock paths, mirrored lenses: derive each from what the system already knows

**Deferred**

- [FEAT-010](./FEAT-010-addresses.md) — Addresses. Start with international formats and validation when work resumes.
- [FEAT-012](./FEAT-012-notifications.md) — Revisit persistent notifications, read state and preferences with mobile.

### Other tickets to triage

These tickets previously lacked a direct link from the boards. Check the linked scope and merged code before scheduling them.

**Access**

- [AUTH-007](./AUTH-007-user-one-writer.md) — Keep user writes in one place
- [AUTH-008](./AUTH-008-permission-filtered-collections.md) — Permission filtered collections
- [AUTH-009](./AUTH-009-permission-changes-in-batches.md) — Permission changes in batches
- [AUTH-010](./AUTH-010-entitlement-anchors-as-rule-references.md) — Entitlement anchors as rule references
- [AUTH-011](./AUTH-011-reach-as-a-condition.md) — Reach as a condition
- [AUTH-012](./AUTH-012-placing-sided-records.md) — Placing sided records
- [AUTH-013](./AUTH-013-role-where-and-role-serialize.md) — Role conditions and serialization
- [AUTH-014](./AUTH-014-nested-down-list-walks.md) — Nested down list walks
- [AUTH-016](./AUTH-016-one-path-to-a-permission-check.md) — One path to a permission check

**Communications**

- [COMM-003](./COMM-003-sender-and-communication-log.md) — Sender and communication log
- [COMM-004](./COMM-004-contact-ownership-verification.md) — Contact ownership verification
- [COMM-005](./COMM-005-rebac-targeting-to-prisma.md) — Translate recipient permissions into Prisma filters
- [COMM-006](./COMM-006-email-versioning-hardening.md) — Email versioning hardening
- [COMM-007](./COMM-007-standardize-orgid-denormalization.md) — Standardize denormalized organization IDs
- [COMM-008](./COMM-008-email-change-resync-login-contact.md) — Resync the login contact on email changes
- [COMM-010](./COMM-010-send-governance-matrix.md) — Send governance matrix
- [COMM-011](./COMM-011-multi-lens-recipient-resolution.md) — Recipient resolution across multiple lenses
- [COMM-012](./COMM-012-adhoc-templates-projection-and-lens.md) — Ad hoc templates, projections and lenses
- [COMM-014](./COMM-014-template-variants-and-untombstone.md) — Template variants and revival

**Frontend**

- [FE-003](./FE-003-schema-driven-filter-helpers.md) — Schema driven filter helpers
- [FE-004](./FE-004-in-memory-filter-evaluator.md) — In-memory filter evaluator
- [FE-005](./FE-005-persisted-slice-bridge-reverify.md) — Reverify persisted store slices

**Product features**

- [FEAT-018](./FEAT-018-transitions.md) — The transitions library shipped. FEAT-028 tracks the remaining inquiry work.
- [FEAT-023](./FEAT-023-typed-inquiry-actions.md) — Distinguish rules for deciding an inquiry from actions on approval and workflows that wait for later outcomes.
- [FEAT-029](./FEAT-029-settings-pages-and-provider-families.md) — Settings pages and provider families
- [FEAT-033](./FEAT-033-transfer-project-inquiry.md) — Transfer project inquiry
- [FEAT-034](./FEAT-034-integration-families.md) — Integration families shipped in #361. Review the remaining credential work.
- [FEAT-035](./FEAT-035-project-artifacts.md) — Project ownership of artifacts is parked.
- [FEAT-036](./FEAT-036-inquiry-metadata.md) — Inquiry metadata

**Infrastructure**

- [INFRA-024](./INFRA-024-source-queries-richer-option-sets.md) — Richer option sets for source queries
- [INFRA-025](./INFRA-025-prisma-relative-operations-extension.md) — Relative operations in Prisma
- [INFRA-042](./INFRA-042-json-rules-source-value-validation.md) — Source value validation in json-rules
- [INFRA-043](./INFRA-043-json-rules-declared-source-tag.md) — Declared source tags in json-rules
- [INFRA-044](./INFRA-044-lens-source-cache-clears-on-write.md) — Lens source cache clears on write
- [INFRA-045](./INFRA-045-json-rules-conditionalbind.md) — Conditional binding in json-rules
- [INFRA-052](./INFRA-052-attribute-definition-sources.md) — Attribute definition sources
- [INFRA-053](./INFRA-053-json-rules-toprisma-array-rule-on-an-undeclared-field.md) — An array condition on an undeclared field in `toPrisma`
- [INFRA-054](./INFRA-054-json-rules-lens-gate-reports-a-null-condition.md) — Lens validation of null conditions
- [INFRA-055](./INFRA-055-prisma-8.md) — Prisma 8
- [INFRA-056](./INFRA-056-stopping-api-finishes-open-requests.md) — Finish open requests during API shutdown

**Testing**

- [TEST-001](./TEST-001-e2e-architecture.md) — End-to-end testing architecture

## Quick Stats

- **Launch priorities** — 7
- **CI project** — 1
- **Backlog** — 49
- **Deferred** — 2
- **To triage** — 40

_Last Updated: 2026-12-29_
