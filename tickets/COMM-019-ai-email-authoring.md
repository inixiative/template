# COMM-019: AI email authoring and zero-LLM prompt builder

**Status**: 📋 Stub — postponed. `template` stays zero-LLM for now; deterministic authoring primitives (`emailTemplate/info`, owner `readLens`, `preview`, and `COMM-017`'s `validateEmailTemplateSave`) ship first so any downstream app can wire AI authoring on its own inference layer.
**Assignee**: TBD
**Priority**: Low (revisit once `template` settles its AI provider strategy in FEAT-004 or a second app needs it)
**Created**: 2026-12-21
**Updated**: 2026-12-21

## Problem

Authoring MJML emails with `@inixiative/json-rules` conditions and owner-scoped tokens is much faster with an AI drafting loop that knows the template's exact lens and holds every generated draft to Save's validation rules. Two shapes cover it: an authoring endpoint behind an AI assistant panel, and a zero-LLM `pasteFromAi` prompt builder.

## Why `template` postpones LLM-backed authoring for now

1. **No LLM inference layer in `template`:** `template` has no `apps/api/src/lib/ai/` client or provider SDK today.
2. **Avoids a parallel inference path in Kingdom:** Kingdom already routes model calls through `requestInference.ts` on metered BYO owner capacity. An env-key Anthropic client backported from `template` would bypass that metering and conflict with BYO capacity.
3. **Request lifecycle rule:** an authoring call can take up to 50 s, and a synchronous POST held open that long conflicts with `R-2026-11-23-05` ("no long-lived open requests"); a `template` design should use a background job / streaming channel or explicit async handoff.
4. **Deterministic primitives already cover the hard half:** `GET /api/v1/emailTemplate/info`, owner `readLens`, `preview`, and `COMM-017`'s no-write `validateEmailTemplateSave` give any downstream app everything needed to ground and verify AI drafts.

## Options when revisiting

- **Zero-LLM path (can ship in UI without this ticket's backend):** add a `pasteFromAi` prompt builder to the email canvas UI so users can copy a lens-grounded prompt into their own AI tool and paste the draft back in.
- **Hosted/LLM path:** settle [FEAT-004](./FEAT-004-ai-providers.md) first (adapter interface so Kingdom plugs into `requestInference.ts` while standalone apps bring a provider adapter), then add async/streamed AI drafting over `validateEmailTemplateSave`.

## Related

- [COMM-017](./archived/COMM-017-email-component-crud-and-backend-cleanup.md) (`validateEmailTemplateSave` dry-run seam)
- [FEAT-004](./FEAT-004-ai-providers.md) (AI provider abstraction stub)
