# FEAT-037: Forms — Tenant-Published Entry Doors over Custom Fields & Inquiries

**Status**: ⏸️ Blocked (by `FEAT-020`)
**Priority**: Medium (standard multi-tenant SaaS intake primitive; Zealot proved the 4-table shape)
**Blocked by**: [FEAT-020: Custom Fields (EAV)](./FEAT-020-custom-fields-eav.md)
**Related**: `Inquiry` (four-step outcome contract), [FEAT-021: Segments](./FEAT-021-segments.md), [INFRA-030: Reference Registry](./INFRA-030-reference-registry.md), [FEAT-026: Settings Primitive](./FEAT-026-settings-primitive.md)
**Created**: 2026-12-15

---

## Overview

A thin, 4-table Forms primitive (`Form`, `FormVersion`, `FormField`, `FormSubmission`) that lets a tenant (Organization or Space) publish multiple customized intake forms — applications, nominations, onboarding questionnaires, partner requests — directly on top of two deeper primitives:

- **Questions & answers** live on [FEAT-020](./FEAT-020-custom-fields-eav.md) (`CustomFieldDefinition` + `IntegrationSource` + `IntegrationMap` + typed `Enrichment` + `EnrichmentVocabulary`).
- **Workflow, review queue, and outcome side effects** live on `Inquiry` (with its four-step `InquiryService` outcome steps and `<type>.<outcome>` app events).

A form owns no question text, option lists, answer blobs, or approval status of its own.

## Why blocked by `FEAT-020`

Building Forms before `FEAT-020` would force one of two dead ends:

1. Storing question definitions/options on `FormField` and answers as `FormSubmission.answers: Json` — creating a parallel EAV system that cannot prefill across forms, cannot promote answers onto a user/contact record, cannot be queried through `json-rules` / `Segment` / `lens`, and would have to be ripped out once `FEAT-020` lands.
2. Bolting tenant-defined questions onto the `Setting` EAV (`FEAT-026`) — `Setting` is a code-registered dial table for app-owned configuration, not multi-source tenant-defined record enrichments.

Waiting for `FEAT-020` keeps `Form` at four minimal tables that compose cleanly with `Inquiry`, `Segment`, `RuleReference`, and `orderedList`.

---

## Data model (ported from Zealot `#3956`–`#4076`)

```
Form (owner, inquiryType, slug, introCopy, successCopy)
  └─ FormVersion (formId, number, publishedAt)
       ├─ FormField (formVersionId, integrationMapId, position, isRequired, shouldPrefill, presetValue)
       └─ FormSubmission (formVersionId, userId, inquiryId, submittedAt)
            └─ heldEnrichments: Enrichment[]
```

- **`Form`:** Owned by an Organization or Space (`slug` unique per owner and reserved after soft delete). Declares `inquiryType` — many `Form` rows attach to one coarse `InquiryType`; never mint a new `InquiryType` per form. Registered as a `RuleReference` target so segment rules (e.g. "Approved Forms") cannot silently dangle.
- **`FormVersion`:** Numbered snapshot of a form's fields (`@@unique([formId, number])`, optional `publishedAt`). Submissions point at the version they answered.
- **`FormField`:** Placement and presentation overrides over an `IntegrationMap` (`@@unique([formVersionId, integrationMapId])`). Ordering managed by the `orderedList` hook (`position`). Supports `isRequired`, `shouldPrefill`, and hidden `presetValue` (not shown to submitters; written on submit like any other answer). Question text, type, and options live on `CustomFieldDefinition` / `EnrichmentVocabulary`, never here.
- **`FormSubmission`:** Event record linking `(formVersion, user, inquiry, submittedAt)`. Holds no answer columns — answers live as `Enrichment` rows (held on the submission for third-party nominations, or held on `(owner, user, map)` for self-applications and moved onto the membership/contact on approval).

### Inquiry extensions needed alongside Forms

When Forms lands, extend `Inquiry` with:

- `Inquiry.formId` (nullable FK to `Form`, written at create and immutable).
- `Inquiry.resolvedAt` (stamped on resolve, drives denial cooldowns).
- `InquiryService` options: `isFormOnly` (refuses direct creation through owner-scoped create endpoints `POST /api/v1/me/inquiries`, `/organization/:id/inquiries`, `/space/:id/inquiries` via `createInquiry` with `422`; must enter through `POST /api/v1/formSubmissions`), `uniqueScope(inquiry)`, `onDuplicate: 'join'`, and `denialCooldownDays`.

---

## Lessons from Zealot to bake in from day one

1. **Exclusivity must match where held answers live.** In Zealot Phase 1 (`#3981`, `#4070`, `#4076`), per-form uniqueness `(person, brand, form)` collided with brand-scoped held answers `(brand, person, map)`: approving Form A moved Form B's answers and hidden `presetValue`s, denied answers stayed held and carried into Form B, and approving A left B open in the queue. Default Phase 1 to **one open request per `(user, owner)`** (and align the denial cooldown with it); defer multi-branch exclusive form groups (`ZLT-7118`) and per-form held answers to an owner-level setting when a real multi-program tenant needs them.
2. **Per-form resolution behavior belongs in `json-rules` on `Form`.** Auto-approve, auto-deny, conditional questions, and form-specific notices (`ZLT-7119`, `ZLT-7120`) attach as rule trees on `Form` evaluated during `send` / `resolve`, never as bespoke boolean flags.
3. **One received queue via `filterLens` + `sourceValues`.** Organization/Space review queues read the standard received-inquiries endpoint filtered by `form` and `status` through a lens — never a separate submissions approval table or duplicate queue API.
4. **Submission validation shares the enrichment writer's contract.** Choice answers are validated against the question's vocabulary/options (`422` on invalid pick); multi-select accepts an array of picks so options containing commas never split ambiguously.
5. **Re-check Zealot before starting.** By the time `FEAT-020` lands in `template`, Zealot's Phase 1/2 Forms rollout (`P-ZLT-958`: `ZLT-7115`–`ZLT-7123`, `ZLT-7178`, `ZLT-7180`, `ZLT-7186`) will be live — review its settled schema and exclusivity rules before porting.
