# FEAT-006: Localization (i18n)

**Status**: 🆕 Not Started (deferred until a second UI language is prioritized)
**Assignee**: TBD
**Priority**: Low
**Created**: 2026-02-06
**Updated**: 2026-12-26

---

## Overview

Implement real internationalization (i18n) for multi-language SaaS apps once an actual second UI language is prioritized. Until then, UI components keep plain inline English strings — no homegrown `*.localization.ts` copy maps or custom runtime locale trees.

## What Already Exists (Keep)

- `<html lang="en">` declared explicitly on all three app roots (no browser-language spoofing while UI is English-only).
- Reference catalogs in `packages/shared/src/reference/` (languages, countries, currencies, timezones).
- `displayLocale` and `defaultTimezone` settings in `packages/shared/src/settings/pieces/localization.ts`.
- Per-locale email content via `EmailTemplate.locale` (content localization is already real and independent of UI chrome).
- Standard `Intl` formatting (`Intl.NumberFormat`, `.toLocaleDateString()`) for numbers and dates.
- Structured API error codes so UI error translation can map by code later without branching on English messages.

## Design Direction When Prioritized

1. **Use an established extraction/compile library** — prefer **Lingui** (`<Trans>` / `t` macro, `.po` catalogs, compiled per-locale chunks) or **Paraglide** (typed tree-shakeable message functions per locale) over a hand-rolled runtime object merger.
2. **Whole-sentence ICU messages only** — never split sentences into arrays or join fragments in English word order (plurals, gender, and word order vary across languages).
3. **Cover the full vertical slice together against a real second locale** — UI chrome in `packages/ui` and `apps/*`, API error-code display mapping, `@template/shared/settings` labels/descriptions, and `@inixiative/rules-builder` operator labels.
4. **Verify layout & RTL on real translations** — test long labels (e.g. German) and RTL (`dir="rtl"`) rather than English-only scaffolding.
5. **Lazy per-locale bundles** — load only the active locale bundle rather than shipping every language inline.

## Anti-Patterns to Avoid

- Do not add sibling `*.localization.ts` `as const` copy maps before adopting a real i18n tool (adds file sprawl and indirection without translator extraction, per-locale chunking, or word-order support).
- Do not build a custom runtime `defineLocalization` / `resolveLocalization` framework in `@template/shared`.

## Related Tickets

- **Blocked by**: None
- **Blocks**: None
- **Related**: `FEAT-011` (dates/timezones)
