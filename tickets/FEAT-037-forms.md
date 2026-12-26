# FEAT-037: Forms — Tenant-Published Entry Doors over Typed Attributes & Inquiries

**Status**: ⏸️ Blocked (by `FEAT-020` rebased on `ATTRIBUTE_MODELS`)
**Priority**: Fourth launch priority, with custom fields and the customer workflow.
**Blocked by**: [FEAT-020: Custom Fields (EAV)](./FEAT-020-custom-fields-eav.md) *(rebase on `ATTRIBUTE_MODELS` first)*
**Related**: `Inquiry` (five-transition lifecycle + per-type app events), [FEAT-021: Segments](./FEAT-021-segments.md), [FEAT-023: Typed Inquiry Actions](./FEAT-023-typed-inquiry-actions.md), [FEAT-026: Settings Primitive](./archived/FEAT-026-settings-primitive.md), [FEAT-028: Inquiry Lifecycle as Transitions](./FEAT-028-inquiry-lifecycle-as-transitions.md), [INFRA-030: Reference Registry](./archived/INFRA-030-reference-registry.md)
**Created**: 2026-12-15

---

## Overview

A thin, 4-table Forms primitive (`Form`, `FormVersion`, `FormField`, `FormSubmission`) that lets a tenant (Organization or Space) publish multiple customized intake forms — applications, nominations, onboarding questionnaires, partner requests — directly on top of two deeper primitives:

- **Questions & answers** live on the shared 6-column typed Attribute capability (`ATTRIBUTE_MODELS` in `packages/db/src/lib/attributes/registry.ts` — `valueBoolean`, `valueText`, `valueNumber`, `valueDate`, `valueJson`, `valueJsonArray`, json-rules operators, GIN filtering, and write validation) once [FEAT-020](./FEAT-020-custom-fields-eav.md) lands tenant-defined field definitions and value rows on top of it.
- **Workflow, review queue, and outcome side effects** live on `Inquiry` (standardized `sendInquiry` / `resolveInquiry` / `cancelInquiry` transitions, `<type>.{sent,approved,denied,changesRequested,canceled}` app events, and `FEAT-023` chained typed actions for outcomes like creating a membership).

A form owns no question text, option lists, answer blobs, or approval status of its own.

## Why blocked by `FEAT-020` (and what `FEAT-020` needs first)

The underlying 6-column Attribute storage and query engine **already exists** in `packages/db/src/lib/attributes/registry.ts` (shipped for `Setting`, `FEAT-026`). However, `FEAT-020` was drafted before `ATTRIBUTE_MODELS` existed and currently specifies a 5-table enrichment platform (`CustomFieldDefinition` + `IntegrationSource` + `IntegrationMap` + `Enrichment` + `EnrichmentVocabulary`).

Before building Forms:
1. **Rebase `FEAT-020` onto `ATTRIBUTE_MODELS`** so tenant-defined custom fields register as an `ATTRIBUTE_MODELS` consumer rather than duplicating the 6-column typed storage, validation, and json-rules operator stack.
2. **Settle the source/axis fork:** does a `Form` act as its own `IntegrationSource`, or do form submissions write under a system `profile` source (removing the need for `FormField` to carry an `integrationMapId` indirection when there is no external integration mapping)?

Building Forms before tenant-defined custom field definitions + typed value rows exist would still force a dead-end `FormSubmission.answers: Json` blob that cannot prefill across forms, promote onto a contact/member, or query through `json-rules` / `Segment` / `lens`.

---

## Data model

```
Form (owner, inquiryType, slug, introCopy, successCopy)
  └─ FormVersion (formId, number, publishedAt)
       ├─ FormField (formVersionId, fieldDefinitionId, position, isRequired, shouldPrefill, presetValue)
       └─ FormSubmission (formVersionId, userId, inquiryId, submittedAt)
            └─ held attribute/enrichment rows
```

- **`Form`:** Owned by an Organization or Space (`slug` unique per owner and reserved after soft delete). Declares `inquiryType` — many `Form` rows attach to one coarse `InquiryType`; never mint a new `InquiryType` per form. Registered as a `RuleReference` target so segment rules (e.g. "Approved Forms") cannot silently dangle.
- **`FormVersion`:** Numbered snapshot of a form's fields (`@@unique([formId, number])`, optional `publishedAt`). Submissions point at the version they answered.
- **`FormField`:** Placement and presentation overrides over a `FEAT-020` field definition (or map, once the source/axis fork above is settled). Ordering managed by the `orderedList` hook (`position`). Supports `isRequired`, `shouldPrefill`, and hidden `presetValue` (not shown to submitters; written on submit like any other answer). Question text, type, and options live on the field definition / vocabulary, never here.
- **`FormSubmission`:** Event record linking `(formVersion, user, inquiry, submittedAt)`. Holds no answer columns — answers live as typed `FEAT-020` rows (held on the submission for third-party nominations, or held on the `(owner, user)` record for self-applications and promoted on approval).

### What happens when a customer submits a form?

Trace one application from the customer’s perspective. What can the customer prefill, which answers does the reviewer see, and what changes for each party on approval, denial or a request for changes? The [customer relationship proposal](./FEAT-039-members-as-customer-relationship-parties.md) describes one possible outcome. Creating a relationship is a design decision because it affects both parties’ access.

[Inquiry resolution](../apps/api/src/modules/inquiry/services/resolveInquiry.ts) already locks the request, checks the version and status, validates the response, runs the inquiry type’s handler and commits the outcome in one transaction. The handler applies the approved change. The [entitlement example](../apps/api/src/modules/inquiry/services/changeEntitlements/index.ts) checks the reviewer’s actual response before writing it. [Typed follow-up actions](./FEAT-023-typed-inquiry-actions.md) and [declarative transition checks](./FEAT-028-inquiry-lifecycle-as-transitions.md) are separate proposals.

### Inquiry & primitive alignment needed alongside Forms

- **`Inquiry.formId`:** Nullable FK to `Form`, written at create and immutable.
- **Form-only entry via permissions, not a controller cutout:** Express "this inquiry type enters only through a Form" in `INQUIRY_TYPES` / ReBAC `send` rules (e.g. requiring `formId` present), never as an `isFormOnly` 422 branch inside `createInquiry`.
- **Uniqueness stays on one primitive:** Extend the existing `unique` rule/registry cleanly rather than adding a parallel `uniqueScope(inquiry)` hook beside `unique: 'targeted' | 'untargeted'`.
- **Per-form rules & cooldowns live in `json-rules` + transitions/audit:** Auto-approve, auto-deny, duplicate handling (`409` vs `join`), and denial cooldowns belong in `json-rules` on `Form` (reading the existing resolution audit log or `FEAT-028` transition history — do not add a duplicate `Inquiry.resolvedAt` column).
- **Chained post-approval actions compose with `FEAT-023`:** Approval outcomes like creating a membership or adding a segment tag align with `FEAT-023` typed actions and `<type>.approved` app events.

---

## Lessons to bake in from day one

1. **Exclusivity must match where held answers live.** Per-form uniqueness `(user, owner, form)` collides with owner-scoped held answers `(owner, user, map)`: approving Form A moves Form B's answers and hidden `presetValue`s, denied answers stay held and carry into Form B, and approving A leaves B open in the queue. Default Phase 1 to **one open request per `(user, owner)`** (and align the denial cooldown with it); defer multi-branch exclusive form groups and per-form held answers to an owner-level setting when a real multi-program tenant needs them.
2. **Per-form resolution behavior belongs in `json-rules` on `Form`.** Auto-approve, auto-deny, conditional questions, and form-specific notices attach as rule trees on `Form` evaluated during `send` / `resolve`, never as bespoke boolean flags on `InquiryService`.
3. **One received queue via `filterLens` + `sourceValues`.** Organization/Space review queues read the standard received-inquiries endpoint filtered by `form` and `status` through a lens — never a separate submissions approval table or duplicate queue API.
4. **Submission validation shares the attribute/enrichment writer's contract.** Choice answers are validated against the question's vocabulary/options (`422` on invalid pick); multi-select accepts an array of picks so options containing commas never split ambiguously.
