# COMM-018: Scheduled-send digest flow and per-list fill rules

**Status**: 📋 Stub — not started. Zealot built this first (`ZLT-6612`, `ZLT-7232`, `ZLT-7233`, `ZLT-7257`); evaluate whether and how to generalize into `template` later.
**Assignee**: TBD
**Priority**: Low (not needed immediately; wait until `template` has a generic scheduled-digest/campaign use case)
**Created**: 2026-12-21
**Updated**: 2026-12-21

## Problem

Scheduled digest emails (e.g., weekly activity digests) carry dynamic repeating lists (`{{#each ...}}`) whose items are queried and ranked at mint time rather than supplied by a single triggering event. Today `template` supports event-driven sends and `{{#each}}` rendering, but has no generic primitive for declaring per-list fill rules, ordering, preview picks, or `RuleReference` edges for list sources on a scheduled send.

## What Zealot built (the shape to study)

- **Scheduled-send list fill rules (`ZLT-7232` / Zealot #3865):** each repeating list slot in a scheduled email declares a fill rule (a `@inixiative/json-rules` condition over the list's model, plus sort/order and a "Use default" fallback) evaluated when occurrences are minted (`mintScheduledOccurrences` / `fillOccurrencePicks`).
- **List fill editor (`ZLT-7233` / Zealot #3922):** UI controls on the email editor to edit each list slot's rule, sort order, and default reset.
- **Preview picks (`ZLT-7450` / Zealot #4014):** before a scheduled send is minted, preview endpoints return read-only sample picks showing what the upcoming send would carry (`previewOccurrencePicks`).
- **Source references & delete gating (`ZLT-7257` / Zealot #3893):** declared list sources write `RuleReference` edges so deleting a referenced record is gated or surfaced as a degraded rule, matching segment and email condition references.

## Open for template

- What generic scheduling / occurrence-minting model `template` wants (cron-backed scheduled sends vs app-owned occurrence tables).
- How per-list fill rules bind to `EmailTemplate.lens` (and `RuleReference` surfaces) without coupling `template` to Zealot-specific domain models (missions/advocates/brands).
- Whether preview picks should be an adapter callback registered per template slug (like `emailTemplateRegistry` data loaders) or a generic Prisma query planner over the slot's narrowed lens.

## Related

- [COMM-001](./COMM-001-email-system.md) (render + send engine)
- [COMM-010](./COMM-010-each-loops-per-block-identifier.md) (`each` loops)
- [COMM-017](./COMM-017-email-component-crud-and-backend-cleanup.md) (`EmailComponent` CRUD & post-#363 backend cleanup)
- Zealot references: `ZLT-6612` (#3784), `ZLT-7232` (#3865), `ZLT-7257` (#3893), `ZLT-7233` (#3922), `ZLT-7450` (#4014)
