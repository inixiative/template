# FEAT-020: Custom Fields (EAV) — the enrichment substrate, with Zealot's lessons

**Status**: 🆕 Not Started
**Assignee**: Aron
**Priority**: Medium (every multi-tenant app with integrations ends up here; Zealot paid for the map)
**Created**: 2026-08-27
**Updated**: 2026-12-24 (the vocabulary table is replaced by a dictionary counted from the data and kept current by a delta job)

---

## Overview

Tenant-definable fields on first-class records ("Industry", "Region", "Salesforce Contact ID"), populated by many sources (a CRM, a CSV import, an AI enrichment run, the user editing in our UI), each source keeping its own contribution, one reconciled value per field, and the whole thing queryable by the rules engine, the paginator, and global search without the schema knowing the fields.

Zealot built this four times over eighteen months — `IntegrationMap` (2024, Alloy/Workato era), `CustomFieldDefinition` + `IntegrationSource` (2026-02, `docs/plans/2026-02-18-custom-fields-api-design.md`), the generic `Enrichment` table + contribution writer (2026-06, `2026-06-27-integration-bridge-and-enrichment-platform.md`), and the typed-value split (2026-08, ZLT-4062). Each layer fixed the previous one's wrong turn and left its columns behind. This ticket is the shape the template ships **once**, and the list of the wrong turns so they are not repeated. INFRA-014 (hydrating an EAV table into a json-rules `FieldMap` for `check()`) and INFRA-024 (the source → field → value option chain) sit on top of this; neither can start without the tables below.

## Objectives

- One schema for definitions, sources, maps, and contributions — uuid-keyed, brand-scoped, typed from day one.
- The rules for **what goes in it** written down: EAV is the opt-in to tenant-definable / integration-writable; app-owned facts stay columns.
- Rules, paginate, and search read it through the lens (one lens per model for every tenant; the tenant rides the bind), never through hand-rolled joins.
- Materialization (one reconciled value per field, its change as the event) designed in, not read-time-only.

---

## The shape (Zealot's, corrected)

```
CustomFieldDefinition ──┐                        IntegrationSource ──┐
 (what a field IS)      │ customFieldDefinitionUuid   (who contributes) │ integrationSourceUuid
                        ▼                                               ▼
                   IntegrationMap  ── one row per (brand, field, source); valueType, aliasKeys
                        │ integrationMapUuid
                        ▼
                    Enrichment  ── one row per (brand, entity, map): the source's contribution
                                   value columns: valueText | valueNumber | valueDate | valueJson
                        │ counted, never copied to a table
                        ▼
              field value dictionary  ── cached: each listed field's values, and how many people hold each
```

`profile` (the value set in our own UI / by an admin) is a **system `IntegrationSource`**, not a special case — a user editing in our app is just another contribution.

---

## Lessons learned in Zealot (each: what happened → the ruling → what the template does)

### 1. When to EAV at all — modeling as a custom field IS the opt-in

- Three times someone proposed a flag to protect a field from the generic enrichment seams: `assertNotAdvocateStatusField` in six seams, `isManaged`, `isReadOnly` on `SystemField` (ZLT-4429). All rejected (UE-4176). Ruling: a `CustomFieldDefinition` + `IntegrationMap` is how a field **volunteers** to be written by integrations and generic seams. A fact an app workflow owns (`advocateStatus`, `joinSource`) is a real column with one write service and audit-on-table; being a column means the generic seams can't reach it *by construction*, which replaces every guard.
- Tell: "the enforcement point must live in the enrichment write path" = the field is in the wrong system. A gap in a downstream rail (reporting, CRM push) is never a reason to move a fact into EAV — extend the rail to carry intrinsic columns.
- **Template:** document this rule beside the schema. No `isManaged`/`isReadOnly`/`isLocked` on the definition. System fields that mirror an intrinsic column compose the column into the resolved read; they don't copy it.

### 2. Identity and provenance ride the same tables — never vendor columns

- `Opportunity.sfdcOpportunityId` + `origin { native, salesforce }` was rejected on sight (ZLT-2827: "we have custom fields for foreign keys in other systems like this… this should be the same in all these models"). The fix: a single nullable `originUuid → IntegrationSource` on every model that tracks where a record came from (null = native), and the external id as an `Enrichment` against a seeded, non-colliding, `isIdentity` system field.
- `isIdentity` + `resolveIdentityCoordinate`: the dedupe coordinate for an inbound batch is the acting source's identity field + the value sent. Scope follows the collision policy — a source-scoped id (a Salesforce opportunity id) dedupes per map; a global natural key (email) dedupes per definition. `(brand, identityScope, identityValue)` unique on the contribution table makes concurrent first-ever creates collide on the DB instead of racing.
- Outbound writeback keys on **our** uuid; the external id is for inbound dedupe only. Internal identity never coalesces with an external id (`sfdcOpportunityId ?? uuid` was the smell).
- Per-integration configuration (sync direction, credentials, echo suppression) lives on `IntegrationSource`, never on a brand-global config ("which integration?").
- **Template:** `originUuid` on any bridged model; `isIdentity` + identity columns on `Enrichment`; `IntegrationSource.syncDirection` etc. No vendor enums, no `<vendor>Id` columns, ever.

### 3. One `IntegrationSource` per platform; raw vs elevated is the map's `customFieldDefinitionUuid`

- The `IntegrationMap` dual-shape bug (ZLT-3076): the same logical mapping existed twice — an auto-pulled "read map" (cfd null, values written against it) and a UI-wired map (cfd set, zero values) — so mapped CRM fields showed "Not set". `resolveDefinitionIntegrationMaps` (a read-time bridge between the two shapes) is a stopgap awaiting deletion.
- A second attempt — hidden "`<Platform> (raw)`" sources + a relink tool — was built and rolled back the same week (`6a4d98a6e`): it re-created the dual axis as raw-source vs curated-source.
- Canonical model: ONE source per platform; a raw dump is a map with `customFieldDefinitionUuid = null` **on that source**; elevation = setting the cfd on the map (`ensureMap` stitches `(source, cfd)` → map, idempotently). The sync writes against the canonical map.
- **Template:** `@@unique([brandUuid, customFieldDefinitionUuid, integrationSourceUuid])` and nothing else creates maps — one `ensureMap`. No `syncType`, `source`/`target`/`object` string columns, no per-vendor integration ids on the map.

### 4. Values are typed at the row, declared once — a single text `value` was the original sin

- `FanUserEnrichment.value LONGTEXT` meant every ordered comparison (`> 100`, `after 2025-01-01`) compared lexicographically — silently wrong. ZLT-4062 split it into `valueText | valueNumber (DECIMAL 38,10) | valueDate | valueJson`, declared by `IntegrationMap.valueType`, with indexes `(integrationMapUuid, valueNumber)` / `(…, valueDate)`. The legacy `value` column survives as a fallback arm until backfilled.
- Retargeting a comparison to the right column is done by **`differentiateEnrichmentValueTypeArgs(model, args)`** — a registry-driven util in `packages/db` (`registries/enrichmentValueColumns.ts`: `{ pinField, valueField, columns }` per participating model), a DMMF walker over root wheres, relation filters, nested include/select wheres, and orderBy, with a fast no-op for unregistered trees so the **two compilers** that produce every ordered comparison (`paginate`, `conditionsToWhere`) call it unconditionally. Ordered ops only; equality/`in`/`contains`/aggregates untouched (DECIMAL would round 18-digit identifiers).
- Rejected, argued through, don't re-propose: a rule-AST rewrite that pattern-matched pin vocabularies (silently reverted to lexicographic on unknown shapes); lens-level typed bindings (the type is per-row-group — depends on the sibling FK's row); an always-on Prisma client extension (fights scripts, changes aggregate shapes, "sometimes you want the raw controls"); a throwing guard (the primitive's own fallback arm is an ordered op on `value`).
- FE parity is a **hydration** question, not a query one: `readEnrichmentValue`/`hydrateUserContext` hand the in-memory evaluator typed JS values (a number, not a numeric string).
- **json-rules 2.26 moved the typing into the rule (Zealot ZLT-5178, #2534).** The 2.26 lens gate checks operator and literal against each column's declared type, so `enrichments any (label = "Employee Count" AND value >= 600)` is now refused at save — `value` is a String column. The post-compile reroute can't rescue it, because the gate runs first. The lens still can't type it either: the column types are fixed, and that this row group fills `valueNumber` is a fact on the field's map, one relation away from anything the rule names (the same reason lens-level typed bindings were rejected above). So **a rule names the typed column itself** — `valueNumber >= 600`, a date rule on `valueDate` — and every emitter writes it that way: the rule builder, the AI prompt (Zealot's match-filter prompt now teaches `valueNumber` / `valueDate`), migrations.
- **What the gate can't see is an app-level check, owned by the EAV layer.** A `valueDate` clause on a field stored as number passes the lens (both columns exist and are typed) and silently matches nobody, because that column is empty for the field's rows. Zealot's match-filter validator reads **every** value-column comparison under an `enrichments` selector — nested groups included, not the first `find()` hit — and checks each against the map's `valueType` (`typedColumnMismatch`, `compareTypedColumn`). The template's version of this belongs beside the contribution writer, run by every save gate that accepts enrichment rules.
- **Stamped literals.** The rule builder stamps `coerceType` on every leaf and keeps text-input literals as strings (`'10'` for an Int list, Decimal strings unrounded — `Number()` would round them, day-only dates). 2.26 compiles a stamped literal the way `check()` coerces it, on every rail; an **unstamped** `'5'` on an Int column is refused. Rules written by AI, scripts or hand-edited JSON may not stamp, so either they stamp or the gate's refusal is the expected outcome — never a lenient compile.
- **Retyping stored rules is a migration, not a service.** Zealot's one-off retyper had no runtime consumer and got moved out of `modules/` into `apps/api/src/scripts/`, built on two primitives: `rewriteConditionLeaves` now tells the rewriter each node's **scope** (the nearest relation or aggregate whose `condition`/`filter` holds it) — `value` is only an enrichment's value when its scope is `enrichments`, and the field that types it is read off that relation (label selector read through nested `all`s) — and the rule-surface registry's `trees` / `mapTrees` (every stored rule column and band, string-encoded JSON stays a string), with validate-after-rewrite and a `findForUpdate` re-read before each write. The template has neither fold helper yet; port both with the rules engine rather than spelling the tree walk out per caller.
- **Template:** typed columns from day one, no legacy `value`, so no fallback arm; the registry + `differentiate…` util ported as-is. **Decision needed (below):** where the declaration lives — Zealot has both `CustomFieldDefinition.valueType` (string, display) and `IntegrationMap.valueType` (enum, storage) and they can disagree.

### 5. Value sets: the menu is counted from the data, never stored beside it

- One field's synced option list grew to **309 KB (3,083 entries)** inside `fieldConfig`. The definitions table became unsortable DB-side (MySQL errno 1038, 256 KB sort buffer — even sorting on another column), and the blob shipped on every definition read. Capping was proposed and rejected: truncation is a syntactic proxy for "what are the valid options".
- This ticket first answered that with an `EnrichmentVocabulary` table plus a `seen` flag. Dropped (Aron, 2026-12-24). The table is a second copy of what the contribution rows already say, and every write, merge, approval and delete would have to keep it right. A cached count can lag the rows, and the next recount puts it right.
- **Two kinds of list, kept apart.** *Closed choices* are written by whoever defines the field and live on the definition as `options`; `validateAttributeValue` refuses anything outside them (`not_an_option`, 422). *Values people hold* are counted. A CRM's picklist is never written into `options`: the next sync carrying a new choice would fail.
- **Template:** no vocabulary table. See [The field value dictionary](#the-field-value-dictionary).

### 6. System fields, ordering, and the seed

- System (default) fields are per-brand rows seeded **upsert-only** with a drift-validation job (ZLT-4030); a second seed path (legacy SQL in the brand-create route) had to be kept in lockstep by hand — one seed path only.
- The unbranded `/system` read serves the generic set **by design**; brand edits to a system row's label/required live on the brand's own row. Divergence is not a bug.
- Ordering is a `position` column + one atomic reorder endpoint (UE-4162); system and custom rows are **one mixed sequence** (ZLT-4242 reversed the interim "system first, then custom" two-block scheme); the CRM form order follows the persisted positions with no package update.
- `valueType` (storage) and `displayType` (control) are independent; a system field's `displayType` is immutable; currency is cents + meta; creating a custom field that collides with a live/system field is rejected (ZLT-3871). `SystemField.required`/`showIf` are contract-only — never persisted.
- **Template:** ship `position`, the reorder endpoint, the upsert-only seed + validation job, and the mixed-sequence rule together, in the first cut.

### 7. Materialization: read-time resolution cannot bridge

- Zealot resolves a field at read time (`resolveFieldValue`: intrinsic column → `profile` → `orderPreference` precedence, first non-null wins). It works for display and it **cannot bridge** A → us → B: a resolved-on-read value has no row, so it emits no change event, so nothing propagates and nothing drives a transition.
- The design that survived two adversarial passes (`2026-06-27-integration-bridge-and-enrichment-platform.md` §3): per-source **contributions** (the `Enrichment` rows, `profile` included as a source) + one **materialized value** per field, derived by a **materialization policy** — a spectrum (non-colliding / partial / fully colliding) generalizing `orderPreference`, **not** the `isColliding` boolean Zealot carries. The materialized value's change is the bridge trigger and the transition driver; a lower-precedence echo that doesn't move it is a no-op, which is what terminates an N-way loop (single-origin echo suppression alone does not).
- **Template:** contributions table + a materialized store (intrinsic fields = the model column; configured fields = a materialized row) designed in from the start, even if v1 only ships the read-time resolver. `isColliding` as a boolean is not the shape — the policy is.

### 8. The rules engine reads it through the lens, by name

- **One `FanUsers` lens for every brand** — the field set is never brand-dependent; the per-brand difference is the bind + the hydrated `sources`. Custom-field rules traverse `enrichments any ( integrationMap.customFieldDefinition.label = "Industry" AND value = … )`, source-scoped by `integrationMap.integrationSource.label = "Salesforce"` — **name → name, no uuid indirection**, so a saved rule survives re-seeding and reads as prose.
- Tenancy and soft-delete are relation-level `where`s on the narrowing (`enrichments.where`, `integrationMap.where` re-asserting the brand bind and `deletedAt notExists`), consumed by `paginate`/search only when a query traverses the relation (`project_lens_visit_wheres_traversal`). A retired map's enrichment rows survive the soft delete; without the guard they keep feeding vocabularies and matching segments. Soft-delete is intrinsic data state → a static clause; `{ bind }` is only for request-scoped values.
- The 3-level option chain (source → field → value) is one composite `groupBy` on the lens `sources` axis, limited to fields whose `ruleUse` is `listed`, by `targetModel`, over the text and list columns. Facets over it: `path: 'enrichments.value'`, `where: [source label =, field label =]`, one card per real linked field (ZLT-3876), selectors for the field pick, presets with variables for the tunable cards (INFRA-029).
- Latent bug found in the RFC: `CustomFieldDefinition.targetModel` written as `'fanUser'` everywhere, one query keyed `'FanUsers'` → matched zero rows. **Template:** `targetModel` is the Prisma model name, validated against the DMMF.
- Legacy rows with NULL uuid FKs are a non-issue by ruling: the new API always writes uuids; a 5-minute backfill cron fills legacy rows. Never design around NULL uuid FKs, never hand-roll a backfill.

### 9. Table layout: one contribution table with an exclusive arc — not one per entity

- Zealot has `FanUserEnrichment` (int PK `userEnrichmentID`, `brandID` string, `userEmail`, `mapID` int, `alloyIntegrationID`, `workatoIntegrationID`, `created_at` — every generation's columns) **and** the clean generic `Enrichment` (uuid PK, exclusive-arc `opportunityUuid | brandReferenceRequestUuid`, unique per `(brand, entity, map)`). Same semantics, two homes, one contribution writer switching on `targetModel`. The split is "deliberate" only in that migrating 7,352+ live rows wasn't worth it mid-flight.
- `mapID` (int) is banned in new work; uuid FKs only. Merging two records must transfer contributions (`transferFanUserEnrichments`); orphaned contributions (map/definition gone) were a remediation project (ZLT-3747).
- **Template:** ONE `Enrichment` table, uuid PK, one nullable FK per bridged model (exclusive arc, one non-null enforced in the writer), `@@unique([brandUuid, <entityUuid>, integrationMapUuid])` per arc, `@@unique([brandUuid, identityScopeUuid, identityValue])`. Definitions carry `targetModel`; the writer maps it to the arc column in one switch.

### 10. Everything else that cost a review round

- **Canonical shapes, no projections**: enrichment payloads on webhooks/app events/API responses are the model's canonical JSON; reshaping happens only at an integration boundary (the per-source adapter). AI is either a rule author or an enrichment writer — never an opaque judge (UE-4168).
- Brand-token auth must reach definition and source reads (ZLT-3686) — an integration mapping its own fields needs them.
- Never `orderBy` a table that can carry a large Json column (the errno-1038 lesson) — which is another reason `fieldConfig` stays small.
- Audit rides the generic AuditLog rail on the table (ZLT-3316); no bespoke history tables for enrichment values.

---

## Performance landmines — design for these, don't discover them

Zealot hasn't hit most of these yet only because it doesn't offer the features that trigger them. The template will. Each landmine below names the mitigation that must exist in the design **before** the feature that steps on it ships.

1. **Sorting / paginating a list BY a custom field.** `ORDER BY` an enrichment value is a join + filesort with no covering index, and the cursor paginator has nothing stable to cursor on. Mitigation: sorts and cursors run against the **materialized read table** (`(entityUuid, definitionUuid)` → typed value columns, indexed `(brandUuid, definitionUuid, valueNumber|valueDate|valueText, entityUuid)`), never against contributions. Cursor = `(sortValue, entityUuid)` composite. If the materialized store isn't built yet, custom-field sort is simply **not offered** — a slow unindexed sort is a feature regression wearing a feature's clothes.
2. **Aggregates across fields** ("advocates per Industry × Region") — EAV's classic weak spot: one self-join per axis on contributions. Mitigation: dashboards and counts read the materialized table (one join per axis on an indexed key), and the values on each axis come from the field value dictionary, never a `DISTINCT` scan during a request. Anything needing more than two axes gets a reporting query on the materialized table, not a clever contributions join.
3. **Reconcile fan-out.** A nightly all-dynamic-segments sweep is `segments × users`, and Zealot's per-user rail hydrates **every** enrichment per user for `check()` — the cost compounds as brands add fields. Mitigations, all three: (a) the **set-based rail is primary** — a segment compiles via `toPrisma` to one query per segment (the DB does the fan-out); per-user `check()` is only for event-driven single-user reconcile; (b) hydration is **batch-first** — one `findMany` + pivot for a page of users, never per-user queries (INFRA-014's runtime contract must say this); (c) reconcile is **incremental** — a materialized-value change event reconciles the affected user against the segments whose conditions reference that field (the lens knows which), with the nightly sweep as backstop, not workhorse.
4. **Materialization write amplification.** Once the bridge exists, every contribution write → recompute → event → webhook fan-out. Mitigations: recompute is per-(entity, field) and reads only that field's contributions; a recompute that doesn't move the materialized value emits **nothing** (the no-op drop is what terminates N-way echo loops — it is a correctness feature that happens to be the perf feature); events coalesce per (entity, field) via `onCommit` + superseding jobs; fan-out is always queued, never inline in the write path.

**Postgres specifics** (the template is already on Postgres — be deliberate about what Zealot inherited implicitly from MySQL):
- Blobs: `jsonb` for `fieldConfig` / `valueJson` / `valueMeta` — TOASTed out-of-line, so sorting the definitions table never drags a blob through the sort (the errno-1038 class doesn't exist here); GIN-index `valueJson` only if a consumer queries into it.
- Soft-delete + uniqueness: **partial unique indexes** (`WHERE "deletedAt" IS NULL`) on the map's `(brandUuid, customFieldDefinitionUuid, integrationSourceUuid)` and the identity coordinate — the deleted+live-pair problem the Zealot RFC left open is one line here.
- Collation: Postgres equality is case- and accent-**sensitive** by default; Zealot's `0900_ai_ci` made label joins and email identity insensitive implicitly. Decide explicitly per column: `citext` (or an ICU nondeterministic collation) for `label`, `fieldKey`, `identityValue`; leave everything else sensitive, field values included, so the dictionary lists `Retail` and `retail` as the two values a rule would match separately. json-rules already gates `mode: 'insensitive'` on the provider.

---

## Proposed template schema (sketch — settle the open decisions first)

**Rebase this before building.** The sketch predates `ATTRIBUTE_MODELS`. Values register as an `ATTRIBUTE_MODELS` consumer with its six typed columns (lists in `valueJsonArray`), definitions come from a table through INFRA-052, and the owner is the template's polymorphic one (user, organization or space), not `brandUuid`. FEAT-037 (forms) waits on this.

```prisma
model CustomFieldDefinition {
  uuid          String   @id @default(uuid()) @db.VarChar(36)
  brandUuid     String   @db.VarChar(36)
  targetModel   String   @db.VarChar(50)          // Prisma model name, DMMF-validated
  fieldKey      String   @db.VarChar(100)
  label         String   @db.VarChar(200)
  valueType     EnrichmentValueType               // text | number | date | json  (storage)
  displayType   String?  @db.VarChar(30)          // control; independent of valueType
  options       Json?                             // closed choices only; never synced, never grown from data
  fieldConfig   Json?                             // small; NEVER an option list
  position      Int
  isSystem      Boolean  @default(false)
  isIdentity    Boolean  @default(false)
  ruleUse       CustomFieldRuleUse @default(typed) // none | typed | listed
  materialization Json?                           // the policy (precedence + conditions), not a boolean
  createdAt / updatedAt / deletedAt
  @@unique([brandUuid, targetModel, fieldKey])
  @@index([brandUuid, targetModel, position])
}

model IntegrationSource {   // one per platform per brand; `profile` and `system` seeded
  uuid, brandUuid, label, isSystem, isActive, syncDirection, sourceMeta Json?, deletedAt …
  @@unique([brandUuid, label])
}

model IntegrationMap {      // one per (brand, field, source); cfd null = raw dump on that source
  uuid, brandUuid, customFieldDefinitionUuid?, integrationSourceUuid, aliasKeys Json?, deletedAt …
  @@unique([brandUuid, customFieldDefinitionUuid, integrationSourceUuid])
}

model Enrichment {          // one contribution per (brand, entity, map)
  uuid, brandUuid, integrationMapUuid
  valueText String? @db.LongText
  valueNumber Decimal? @db.Decimal(38, 10)
  valueDate DateTime? @db.DateTime(3)
  valueJson Json?
  valueMeta Json?, sourceUpdatedAt?, ingestedAt?
  identityValue String? @db.VarChar(255), identityScopeUuid String? @db.VarChar(36)
  <model>Uuid String? … one nullable FK per bridged model (exclusive arc)
  @@unique([brandUuid, <model>Uuid, integrationMapUuid]) per arc
  @@unique([brandUuid, identityScopeUuid, identityValue])
  @@index([integrationMapUuid, valueNumber]) @@index([integrationMapUuid, valueDate])
}
```

Plus: `originUuid → IntegrationSource` on every bridged model; `packages/db/src/registries/enrichmentValueColumns.ts` + `differentiateEnrichmentValueTypeArgs`; `ensureMap` / contribution writer / `resolveIdentityCoordinate`; the lens narrowing for `enrichments` with the relation-level wheres and the 3-level `sources`; system-field seed (upsert-only) + validation job; `position` + reorder endpoint.

---

## The field value dictionary

The menu a rule builder shows for a field: its values, and how many people hold each. Aron's direction (2026-12-24): keep a dictionary, and probably a delta job that updates it as values change, rather than only a scheduled recount. The mechanism below is the proposal for building that.

```ts
// On the rule's own lens, so the menu and the rule read the same rows.
const listedValues: SourceSpec = {
  where: {
    field: 'integrationMap.customFieldDefinition.ruleUse',
    operator: Operator.equals,
    value: 'listed',
  },
  groupBy: 'integrationMap.customFieldDefinitionUuid',
};

// One target per listed field, so a change recounts that field and no other.
export const customFieldValueCounts = makeRollingCache({
  name: 'customFieldValueCounts',
  intervalSeconds: 60 * 60,
  targets: {
    model: 'CustomFieldDefinition',
    args: { where: { ruleUse: 'listed' }, select: { uuid: true } },
  },
  results: { counts: ({ uuid }) => cacheKey('customFieldValueCounts', uuid, ['v1']) },
  compute: async ({ uuid }, { results, write }) =>
    write(results.counts({ uuid }), await countFieldValues(uuid)),
});
```

### What it shows

- **`ruleUse` says how a rule may use a field.** `none`: not at all. `typed`: a rule can test it, but its values are never shown. `listed`: its values are offered. The default is `typed`, because a field can hold phone numbers or notes and nobody should have to remember to hide them.
- **The count is of distinct people**, once each even when two sources agree, over the rows the rule itself reads. A form answer nobody has approved is in neither. Each item of a list counts on its own.
- **`ruleUse` is read before the cache on every request**, so switching a field off `listed` hides its values at once instead of at the next recount.
- **The entry covers the whole tenant.** Someone who may see only some of its people is never served it; they type the value.
- **An empty cache reads as "computing"**, with the channel that announces the result. A field with no values stores an empty list, so the two never look alike.
- Dates and numbers take range filters, not menus.
- No sidebar of live counts that narrow as you filter. That is a different product (FE-004) and isn't needed here.

### Keeping it current: the delta job

- A write to a value queues, on commit, a recount of **that field only**, through the existing `refreshRollingCacheTarget` job. This is `onWrite: 'rebuild'` from INFRA-044, and this cache is its first user.
- **Recount the field; don't add and subtract.** A recount can run twice, or cover a thousand writes at once, and still be right. A running total drifts the first time a write is missed or repeated.
- **The scheduled pass stays as the backstop**, for changes the write hook doesn't see as a value change: a person deleted, a form answer approved, a definition edited. With the delta in place it can run less often than hourly.
- **A write during a recount must cause exactly one more, and steady writes must not keep restarting it.** Today's pieces don't give both. The queued mark clears only when a refresh ends, so a write that skips because of it is missed; queueing on every write replaces the running refresh, so a long import could keep it from ever finishing. Likely shape: clear the mark when the recount starts reading, and delay each queued recount by longer than one takes. Settle it in INFRA-044, in the rolling cache itself.
- `MAX_ROLLING_CACHE_TARGETS` (10,000) now counts listed fields across every tenant, and going over it throws. Raise it on purpose before that many exist.

### Counting

- **Count in Postgres.** Measured 2026-12-24 on one list field, distinct people: 500,000 people took 8.4 s when the app read the rows and 0.38 s when Postgres counted. At 50,000 it was about 0.3 s against 0.03 s.
- Prisma's `groupBy` can't count the items of a list, so this probably needs a counted source query in json-rules, in its own PR.

**What was run** (2026-12-24, throwaway database, `Setting` standing in for the value table, one cache entry per tenant): for 10 of 10 values, the count equalled the number of people a matching rule finds; a full refresh for about 100,000 people took 0.73 s. **Not run:** the delta job, one entry per field, and the `ruleUse` check before the cache.

---

## Tasks

### Schema + primitives
- [ ] The four models above, rebased on `ATTRIBUTE_MODELS`, uuid-keyed, brand-scoped, typed columns only (no `value` text fallback)
- [ ] `originUuid` on the first bridged model (FanUser/Contact equivalent) — the pattern every later model copies
- [ ] `enrichmentValueColumns` registry + `differentiateEnrichmentValueTypeArgs`, called unconditionally from `paginate` and the rules compiler — and on json-rules ≥ 2.26, rules name the typed column themselves (the gate refuses an ordered comparison on a text column); decide whether the rules half of `differentiate…` survives once nothing writes `value` comparisons
- [ ] Typed-column ↔ `valueType` check for every save gate that accepts enrichment rules (every comparison under the selector, nested included) — the lens can't see it
- [ ] `ensureMap` (the only map creator) + contribution writer (typed column by declared type; exclusive-arc switch on `targetModel`) + `resolveIdentityCoordinate`

### Field value dictionary
- [ ] `ruleUse` on the definition, default `typed`, read before the cache on every request
- [ ] Counted source query (distinct people, list items split), counted in Postgres; json-rules PR if the source query has to change
- [ ] `customFieldValueCounts` rolling cache, one target per listed field, imported by the worker barrel
- [ ] Delta job: a value write queues that field's recount on commit (INFRA-044 `onWrite: 'rebuild'`)
- [ ] Tests: a value's count equals the people its rule matches; a write during a recount shows up; steady writes don't stop a recount finishing; switching off `listed` hides values at once; one tenant never sees another's

### Definitions
- [ ] System-field registry, per-brand upsert-only seed, drift-validation job — one seed path
- [ ] `position` + atomic reorder endpoint, one mixed sequence, JS-side never needed because `fieldConfig` stays small
- [ ] Create/update validation: collision with live/system field, immutable system `displayType`, `targetModel` ∈ DMMF

### Reads
- [ ] `resolveFieldValue` (intrinsic → profile → precedence) as the v1 read; materialized store designed (schema reserved), materialization policy on the definition
- [ ] Typed hydration for the in-memory evaluator (`readEnrichmentValue` → JS number/Date, never strings)

### Lens / rules / search
- [ ] Port `foldConditionTree` + `rewriteConditionLeaves` (with `LeafScope`) and the rule-surface `trees` / `mapTrees` registry — the only tree walkers rule migrations and validators use
- [ ] `enrichments` narrowing on the anchor lens: brand bind + soft-delete wheres on the relation, `picks`, 3-level `sources` groupBy
- [ ] Facets: per-source container, per-field cards, field selectors, presets with variables (INFRA-029) — the Zealot `segmentDecoration.ts` shape, minus its side-channel
- [ ] Simple search / paginate traverse `enrichments` with the relation wheres (visit-wheres fold)

### Performance (the landmines, as work items)
- [ ] Materialized read table = the ONLY surface for sort-by-field, cursor pagination, and aggregates; custom-field sort is not offered until it exists
- [ ] Batch-first hydration helper (page of entities → one fetch → pivot) — the contract INFRA-014 documents; no per-entity enrichment queries anywhere
- [ ] Set-based reconcile (toPrisma, one query per segment) primary; event-driven incremental reconcile keyed off materialized-value changes + which segments reference the field; nightly sweep as backstop
- [ ] No-op materialization drop + per-(entity, field) event coalescing (`onCommit` + superseding job); queued fan-out only
- [ ] Partial unique indexes on soft-deleted uniques; `jsonb` blobs; explicit `citext`/ICU collation on label/key/identity columns
- [ ] A seeded perf fixture (1 brand × 50 fields × 100k entities × 3 sources) with EXPLAIN assertions on: segment compile, sort-by-field, two-axis aggregate, one field's recount — so regressions fail a test, not production

### Docs
- [ ] "When to EAV" rule + the anti-patterns list (guard flags, vendor columns, option blobs, dual maps, read-time-as-bridge) in `docs/`

---

## Open Questions

- **Where does `valueType` live?** Zealot declares storage type on the map (`IntegrationMap.valueType`, per source) and a display type on the definition; they can disagree. One declaration on the definition, with the pin traversing `integrationMap.customFieldDefinition` (two hops from the row), vs. keeping it on the map (one hop, per-source override possible). Lean: definition — a field has one type; a source that sends something else is a coercion at the boundary, not a second type.
- **Materialized store in v1?** Contributions + read-time resolution ships first; the materialized row is what bridging and transitions need (FEAT-018) — **and** what landmines 1–3 above hang on (sort, aggregates, incremental reconcile). Reserve the schema now or add later with a backfill?
- **Does the menu need a list per source?** The dictionary counts per field. A rule can also name one source ("Industry, according to Salesforce"), and its menu should then show that source's values. Those would be separate counts: adding sources together counts a person twice when two sources agree. Lean: per field first; add the source when a screen lets someone pick one.
- **Name**: `CustomFieldDefinition` / `Enrichment` are Zealot's words; `FieldDefinition` / `Contribution` are the RFC's. Pick once; the lens paths (`enrichments.value`) become rule text that outlives the rename.

---

## Related

- **INFRA-014** — Source Primitive: hydrating this table into a json-rules `FieldMap` for `check()` (the EAV pivot). Builds on these tables.
- **INFRA-024** — source → field → value option chain (`sources` axis); the picker this feeds.
- **INFRA-042** — json-rules validates a rule's value against its source's options; for a listed field those options are the dictionary's values.
- **INFRA-044** — source caches cleared or rebuilt on write; the delta job is its `rebuild`.
- **INFRA-052** — attribute definitions from a table; goes first.
- **FEAT-037** — forms; blocked by this ticket.
- **INFRA-023** — serializable dynamic where + `{ bind }` (brand bind on the enrichment narrowing).
- **INFRA-028** / **INFRA-029** — prose + preset variables over the enrichment facets.
- **FEAT-017** — audit lineage (enrichment values ride the generic rail); **FEAT-018** — transitions (materialized-value change as the driver); **FEAT-019** — actor attribution (`IntegrationSource` as actor).
- **DB-001** — mutation lifecycle transaction identity (the contribution writer runs inside it).
- Zealot ZLT-5178 / #2534 — json-rules 2.26 bump: typed-column rules, stamped-literal guards on every gate, `LeafScope` on `rewriteConditionLeaves`, `apps/api/src/scripts/migrateEnrichmentValueComparisonsToTypedColumns.ts`.
- Zealot: `docs/plans/2026-02-18-custom-fields-api-design.md`, `2026-06-27-integration-bridge-and-enrichment-platform.md`; ZLT-2827, ZLT-3076, ZLT-3214, ZLT-3876, ZLT-4030, ZLT-4062, UE-4162, ZLT-4242, ZLT-4306, ZLT-4324, UE-4176, ZLT-4429; `packages/db/src/registries/enrichmentValueColumns.ts`, `apps/api/src/modules/enrichments/services/contributionWriter.ts`, `apps/api/src/modules/groups/lib/customerRelationshipLens.ts`.
