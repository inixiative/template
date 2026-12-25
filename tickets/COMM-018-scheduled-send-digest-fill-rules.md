# COMM-018: Scheduled-send digest flow and per-list fill rules

**Status**: 📋 Stub — not started. Evaluate later whether and how a generic version belongs in `template`.
**Assignee**: TBD
**Priority**: Low (not needed immediately; wait until `template` has a generic scheduled-digest/campaign use case)
**Created**: 2026-12-21
**Updated**: 2026-12-21

## Problem

Scheduled digest emails (e.g., weekly activity digests) carry dynamic repeating lists (`{{#each ...}}`) whose items are queried and ranked at mint time rather than supplied by a single triggering event. Today `template` supports event-driven sends and `{{#each}}` rendering, but has no generic primitive for declaring per-list fill rules, ordering, preview picks, or `RuleReference` edges for list sources on a scheduled send.

## Shape to evaluate

- **Scheduled-send list fill rules:** each repeating list slot in a scheduled email declares a fill rule (a `@inixiative/json-rules` condition over the list's model, plus sort/order and a "Use default" fallback) evaluated when occurrences are minted (`mintScheduledOccurrences` / `fillOccurrencePicks`).
- **List fill editor:** UI controls on the email editor to edit each list slot's rule, sort order, and default reset.
- **Preview picks:** before a scheduled send is minted, preview endpoints return read-only sample picks showing what the upcoming send would carry (`previewOccurrencePicks`).
- **Source references & delete gating:** declared list sources write `RuleReference` edges so deleting a referenced record is gated or surfaced as a degraded rule, matching segment and email condition references.

## Open for template

- What generic scheduling / occurrence-minting model `template` wants (cron-backed scheduled sends vs app-owned occurrence tables).
- How per-list fill rules bind to `EmailTemplate.lens` (and `RuleReference` surfaces) without coupling `template` to one app's domain models.
- Whether preview picks should be an adapter callback registered per template slug (like `emailTemplateRegistry` data loaders) or a generic Prisma query planner over the slot's narrowed lens.

## Related

- [COMM-001](./COMM-001-email-system.md) (render + send engine)
- [COMM-010](./COMM-010-each-loops-per-block-identifier.md) (`each` loops)
- [COMM-017](./COMM-017-email-component-crud-and-backend-cleanup.md) (`EmailComponent` CRUD & post-#363 backend cleanup)
