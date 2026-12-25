# INFRA-028: Lens prose decorator — presentation metadata (labels, icons) for FE + AI

**Status**: 🆕 Not Started — placeholder / problem framing only, no shape decided.
**Assignee**: Aron
**Priority**: Medium (polish over the builder surface; not blocking — surfaces render off raw field paths today)
**Created**: 2026-07-13
**Updated**: 2026-07-13

The lens is the single source of truth for what a surface can reason over — `exposedSurface(lens)` drives the builder surface (INFRA-017), `sourceQueries`/`SourceValues` decorate the option sets (INFRA-024), `checkRuleAgainstLens` gates writes. But a lens carries only field **paths + kinds** (+ enum members); it has no human-facing presentation metadata. This ticket is the **static presentation axis** — the sibling of INFRA-024's dynamic option-value axis.

Motivating case: a segment builder derives its AI condition-generation prompt from `exposedSurface(customerRelationshipLens)` instead of a hand-authored static schema. That kills the second source of truth, but a static schema also carries curated labels (`Account Balance` for `balanceAmount`) — without them the FE title-cases raw paths and the AI sees raw field names, and there's nowhere to hang a per-field icon.

---

## The pull

Two consumers want the same thing the lens doesn't carry:

- **FE rule builder** — a display label + icon per field/relation, instead of a title-cased path.
- **AI prompt builder** — human labels in the field-path listing so the model reasons over `Account Balance`, not `balanceAmount`.

Both are **presentation only**. Hard constraint: a decorator entry must never widen or narrow what's segmentable — the lens `picks` stay the sole authority for the security/validation surface. A field the lens doesn't expose has no decorator; a decorator can't expose a field.

## Worked example — a custom field mapped from an integration (sources + prose together)

The field that most needs this decorator is also the one that most needs a **source** (INFRA-024), so the two axes are easiest to see side by side. It uses a customer lens and the json-rules source primitive (`sources?` on a narrowing → `sourceQueries(lens)`; `runSources` in `rules-builder/src/schema/sources.ts`).

**The data chain.** A tenant's custom fields aren't dedicated columns — they ride a `fieldValues` relation:

```
Customer.fieldValues → FieldValue { value, fieldMapId, organizationId }
  → FieldMap { id, organizationId, fieldDefinitionId, sourceId, source }
    → FieldDefinition { key, label, valueType, displayType }
```

So the condition a tenant admin actually wants — *"customers whose **[Business Unit]** (from **[Salesforce]**) is **[EMEA]**"* — is `fieldValues SOME { fieldMapId = <map for (source=Salesforce, definition=BusinessUnit)> AND value = 'EMEA' }`. The `fieldValues` node in the lens is tenant-bound:

```ts
fieldValues: {
  picks: ['value', 'fieldMapId', 'sourceUpdatedAt'],
  where: { field: 'organizationId', operator: 'equals', bind: 'organizationId' },
},
```

**Setting up the sources.** To make `fieldMapId` and `value` constrained pickers instead of free-text UUIDs, add a `sources` entry per field (`fieldName → Condition | SourceSpec`). `sourceQueries` compiles each to `SELECT DISTINCT(field) FROM <model> WHERE <node-narrowing ∧ source-where>`; the app runs it (`toPrisma`/`toSql`, already tenant-scoped because the `organizationId` bind resolved *into* the lens first) and folds the result back as `SourceValues`. Two problems surface immediately, and they are exactly INFRA-024's three open questions:

1. **All-configured, not used-only (Q1).** A bare `sources: { fieldMapId: true }` on the `fieldValues` node compiles `DISTINCT(fieldMapId)` over **FieldValue** — only maps some customer already has a value for. The builder wants every **configured** map for the tenant (the `FieldMap` set, which also carries the clean `organizationId` column and the `fieldDefinitionId`/`sourceId` pairing). Per json-rules, a referenced-model option set is declared at a **relation-traversed narrowing node** so it compiles over whatever model the path resolves to — i.e. traverse `fieldValues.fieldMap` and source `id` there, not on the field-value column.

2. **The label lives one hop past the source (Q2).** `SourceSpec.label` is a **sibling column on the same model** — but the human label for a map is `FieldDefinition.label` ("Business Unit"), one relation beyond `FieldMap`. Same for the source's name ("Salesforce"). Today the source can only self-label from a column on `FieldMap`; the curated cross-model label is the records/labels gap. This is also where the **prose decorator earns its keep**: the field definition row already carries curated `label` + `displayType` (→ icon), so the decorator is the natural static carrier for a custom field's presentation, keyed off the resolved `fieldDefinitionId` — the raw builder path (`fieldValues.fieldMapId`) is an opaque id with nothing human on it.

3. **`value` is scoped by the map you picked (Q3).** The option set for `value` is `DISTINCT(value)` over FieldValue **for the chosen `fieldMapId`** — a dependent/cascading source. `sourceQueries` materializes each sourced field independently; it has no notion of coordinate B narrowed by coordinate A. This is the hard one.

**Takeaway for this ticket.** The decorator (labels/icons) and the source (values) are separate axes but meet on exactly this field: for a custom field the decorator's `label`/`icon` should resolve from the bridged `FieldDefinition` (`label`, `displayType`), while the selectable values come from the source. Whatever keying INFRA-024 settles for cross-model source labels, the decorator should mirror it (see Q2 below) so a field definition is described once, not twice. The value-set mechanics themselves are **INFRA-024's** to define — this ticket only owns the static label/icon.

## Open questions (shape TBD)

1. **Where does it live?** A parallel `prose?: Record<path, { label?; icon?; help? }>` on the narrowing? A separate decorator map resolved alongside `exposedSurface`? Or ride the projection the way `sourceValues` does (INFRA-017 already folds `{ lens, sourceValues }`) → `{ lens, sourceValues, prose }`?
2. **Keying.** By full path (`orders.productId`) vs by `(mapName, model, field)`? Path is surface-specific; `(model, field)` is reusable across surfaces — mirror whatever `SourceValues` settles on (INFRA-024 Q2).
3. **Localization.** Labels are user-facing copy → single string or a locale key (FEAT-006)? Placeholder assumes plain strings for MVP.
4. **Icons.** Icon identifier (name in a shared set) vs asset ref — a presentation-registry concern, probably not the lens's to own.

## Not in scope

Choosing the mechanism; json-rules / rules-builder implementation planning (a `FEAT-*` once a direction is picked). Dynamic per-tenant option **values** — that's INFRA-024. This ticket names the static presentation axis and keeps it distinct from both the security surface (`picks`) and the option-value surface (`sources`).

## Related

- **INFRA-017** — Builder Surface (`exposedSurface`); the consumer + likely carrier of the decorator.
- **INFRA-024** — `sourceQueries` richer option sets; the *dynamic* sibling axis (values) where this is the *static* one (labels/icons). Owns the value-set mechanics in the worked example above.
- **INFRA-014** — Source Primitive (EAV/custom-field *table hydration*); the custom-field chain in the worked example is the surface it hydrates.
- **FEAT-006** — Localization (labels are user-facing copy).
