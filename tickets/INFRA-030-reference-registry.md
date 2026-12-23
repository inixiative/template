# INFRA-030: Reference registry — the rows a rule names, as edges

**Status**: 👀 Review — built on this branch, then hardened by a 4-agent adversarial pass (races fenced, vocabulary gated, projection keyed); json-rules 2.20.0 `ruleSourceValues` shipped with its own fix round
**Assignee**: Aron
**Priority**: Medium
**Created**: 2026-08-31
**Updated**: 2026-09-30

> Zealot hit this as ZLT-4441 / #2116 (write-only edge table + DB hook, reviewed 2026-08-31 with the
> rulings below) after the ZLT-4331 review proved per-surface tree scanning doesn't scale: a delete
> guard covered two referencing surfaces and missed two more, and a `none` rule over a deleted target
> is vacuously true for the whole tenant. This is the template's version — same primitive,
> Postgres-shaped — with email conditionals as the first surface, and the ruling that email's
> `componentSlugs` does **not** ride it.

---

## Problem

A stored rule (`{{#if rule=…}}` in an email body, `Groups.conditions` in Zealot) can name another
row: "recipient is tagged X", "members of segment Y". Nothing recorded that edge, so three questions
were each answered by scanning every rule-bearing column:

- **Delete gate** — "who references X?" before X is soft-deleted. Per-surface scans miss surfaces
  added later, by construction.
- **Ordering** — dependency-ordered reconciliation (topo layers over the reference graph) needs the
  edges per tenant; recomputing them from trees per pass is the cache-invalidation problem.
- **Staleness** — when X is gone anyway (out-of-band write, legacy path), the rule must not be
  evaluated: `any` degrades to false, `none` becomes everyone. Detecting that at evaluation time is
  another tree walk, on the hot path.

Email already solved the first two for one edge type in one domain: `componentSlugs String[]` with a
GIN index, derived on save, `missingComponentSlugs` as the broken-refs projection, and the
`emailVersioning` hook walking the reverse edges on every save/soft-delete. That works because the
edge is homogeneous (component → component) and Postgres arrays index. Rules reference rows across
models, and a Json column's contents aren't indexable — so the edges become rows.

## What shipped

### `RuleReference` — false polymorphism on both axes

`packages/db/prisma/schema/ruleReference.prisma`. `sourceModel` + `sourceEmailTemplateId` /
`sourceEmailComponentId`; `targetModel` + `targetTagId` / `targetOrganizationId` / `targetSpaceId`; both axes in
`PolymorphismRegistry`, so the `rules` hook enforces exactly-one-FK and the type fields are
immutable. Real relations on both ends, `onDelete: Cascade`. Edge identity is one partial unique per
(owner, referenced) branch pair — the Contact / EmailTemplate convention. No `updatedAt` /
`deletedAt`: append/delete only, a row is never mutated. Tenant scoping is derived through the
owner, never denormalized onto the edge.

Not a bare `(model, id)` string pair (Zealot #2116's first cut). Typed relations are what the
consumers need: `include` on either end, relation-scoped `deletedAt` joins, and a hard delete on
either side removing the edge at the DB.

### Extraction is the lens's — `ruleSourceValues` (json-rules 2.21.1)

`ruleSourceValues(lens, rule)` reports the values a rule compares at each source the lens declares,
keyed by `projectByPath`'s `path` + `field` with the source's model — the caller never spells a
dotted path (the #9/#10 shape, rejected for exactly that). Nested and dotted relation spellings are
one path; quantifier- and operator-blind (`none` / `notIn` name their values as much as `any` /
`in`) except no-value operators; a windowing `filter` is walked at its anchor; an aggregate's own
threshold is not a source value; `path` / `bind`, non-enumerating operator shapes (substring,
pattern, range, window) and unknown operators report `dynamic`. A `dynamic` leaf names no row,
so it registers no edge — it is not a refusal (ruling 2026-09-10, below). This registry is the
named first consumer that API was waiting for.

Which models are referenceable is the registry's answer, not a surface's:
`RULE_REFERENCEABLE_MODELS` (`packages/db/src/utils/ruleReferenceable.ts`) is the `targetModel`
axis of `PolymorphismRegistry.RuleReference`. A rule-tracked lens never exposes an FK column:
`omitForeignKeys(lens)` (`packages/db/src/lens`, the `omitSensitiveFieldsFromLens` shape) omits every FK column
`prismaMap` knows, on every model, wherever it appears. Sources are the surface's own:
email has one rule lens per template — `emailLens` (`packages/email/src/rules/emailProjection.ts`)
wraps in `omitForeignKeys` and declares `sources: { id: { label: 'name' } }` as a `mapDefaults`
entry per `RULE_REFERENCEABLE_MODELS`; the api's `emailTemplateRuleLens` builds it, the builder
gets its `exposedSurface` (sources stripped), save and settle keep the narrowing; the segment lens
(FEAT-021) declares its own labeled, owner-scoped id sources. `ruleReferences(lens, rule)`
(`packages/db`) keeps the id-field sources (`prismaMap.isId`) as row references;
`contentRuleReferences(lens, ...contents)` (email) folds every `{{#if}}` block, branch and nesting
(`collectRules` in the condition parser). Adding a referenceable model = a `RuleReference` FK
column + a registry entry (the referenced-side hook and email's id sources derive); adding a
rule-bearing column = a `syncRuleReferenceEdges` call from its save path.
Segment (FEAT-021) is the second source and the fourth target model: `sourceSegmentId` /
`targetSegmentId`, edges written by the `segmentRuleReferences` after-write hook.

### No owner-side hook

Edges are written by `syncRuleReferenceEdges(owner, references)` — a service in `packages/db`,
fronted for email by `syncRuleReferences(owner, contents, lens)` in `packages/email/src/rules/`
(vocabulary gate + `collectRules` over MJML and subject), called by `saveEmailTemplate` inside its
transaction for the template and each component it saved. That is the only writer of `mjml`/`subject` in the repo, so there is
nothing for a hook to catch that the call does not. The gate (vocabulary, delta against live rows
under `findForUpdate`) throws `RuleReferenceError`, a sibling of
`ConditionValidationError` on the same path. The one hook left is on the referenced side.

### Staleness — two clocks on the edge row

An edge has to survive the row it names, and say so. Two ways a target leaves, two signals, both
on the edge:

* **Soft delete** — `ruleReference:target` copies the target's `deletedAt` onto every edge that
  names it, matched on `(targetModel, targetId)`. One `updateManyAndReturn` per model, no
  walk and no closure. Re-resolve rather than set-once, so an undelete clears it.
* **Purge** — the referenced FK carries no `onDelete`, so Postgres `SET NULL`s it and the edge
  stands with `targetId` still naming the row that went. No hook can see a purge (the client
  path is refused by `preventHardDelete`; the redact path is raw), which is why this one is the
  database's job rather than a listener's.

### True polymorphism beside the false

The referenced axis carries both: the typed FK **and** `targetId`.

They are two clocks on one fact. The FK is the *relation* — owned by referential integrity, and it
goes null at exactly the moment the row ceases to exist. `targetId` is the *name* — owned by
the rule content, written once and never updated. They agree for the whole time the target is
alive and diverge precisely at the moment worth detecting, so the divergence is the signal.
`syncRuleReferenceEdges` writes both from the same value, so they agree by construction.

That is also what makes the *read* flat. `ruleReferenceIssues(edges)` — a pure function in
`@template/db`, no relations — answers "which of these no longer resolve" from the edge rows
alone, so a consumer writes `include: { sourceRuleReferences: true }` and never has to grow that include
when a model becomes referenceable. `composeTemplate` reads the template's edges and those of the
components the cascade actually resolved (`expandComponentTagsFromOwnerCascade` now returns their ids), and hands
`interpolate({ liveRefs })` the keys that survive. What the renderer does with that set is the next
section's — it is the one fork, not the email package's own.

### `branchOnRuleHealth` — the one fork a stored rule is evaluated through

`packages/shared/src/rules/ruleHealth.ts`, in `shared` because it is pure: json-rules plus a live set
the caller hands in. `branchOnRuleHealth({ lens, rule, references, live, bindings }, { degraded, sound })`
asks, at evaluation and against the *current* lens, whether the rule can be evaluated correctly.
Two questions, one answer (ruling 2026-09-10):

* **bindings** — every name `requiredBindings(rule)` reports is present in the caller's map.
  A bind the author marks `bindOptional` (json-rules 2.22.0) is not required; unsupplied, it
  evaluates and compiles as `null`, and the leaf is never pruned.
* **validity** — the lens still admits the rule (`checkRuleAgainstLens`, so a lens change after
  save degrades the rule instead of silently narrowing it), and every row it names is in the live
  set the caller confirmed. An absent set is nothing confirmed, so every reference is an issue —
  absence is the answer on every arm.

A rule that reads its value from `path` / `bind` names no row: it registers no edge and is not
degraded for it. Refusing that was the registry's limitation leaking into evaluation, not a
soundness question — a bound value is valid exactly when the binding is supplied.

Degraded means "do nothing new, say why": the arm receives every issue, not the first. Sound runs
the caller's evaluator. Extraction (`ruleReferences`) stays in the rules module that knows which
sources are ids; the live set comes from the caller's own read, locked when the sound arm decides
money. Nothing about degradation is stored. `evaluateConditions` runs every branch through it —
degraded is a rule error, never a match, and the template's `onError` policy decides. Existing
state is never touched by a degraded rule.

### Open: a lens that lives in a row

Extraction is a function of two inputs — the rule content and the lens — and a save-time sync only
observes the first. A per-template lens is fine, because editing it *is* an owner write. A shared
lens authored as data is not: change it and every owner's edges are wrong at once with no write to
notice. Re-deriving on a base-lens change is a sweep over `syncRuleReferenceEdges(owner, refs)`, the
same callable a backfill loops over, triggered by a job rather than by a save. Deliberately not
built here — the constraint is written down so the owner set stays open rather than being
tightened around today's two models.

### Tests

`apps/api/src/hooks/ruleReference/ruleReference.test.ts` (DB-backed — scoper,
preventHardDelete, rules): typed edges per surface and per referenced model, subject as a surface,
set-diff keeps survivors, clear, components, a soft-deleted row and a row read from `path` are
refused, a soft-delete stamps every edge naming the target and a restore clears them, a purge nulls
the FK and leaves the edge naming the row, the client refuses a hard delete.
`apps/api/src/lib/email/saveEmailTemplate.test.ts`: a missing row and a describing operator are
refused. `apps/api/src/hooks/falsePolymorphism/hook.test.ts`: the registry refuses a contradicting FK.
`packages/shared/src/rules/ruleHealth.test.ts` (8): sound, reference issue, no live set, no
references, missing binding, supplied binding (null included), lens drift, every issue reported.
`apps/api/src/modules/segment/tests/segmentRuleHealth.test.ts`: a gone segment degrades evaluation
and the read says why until restore, a membership loop refused at save, a resent rule keeps its dead
reference while a changed rule naming it is refused.
`packages/email/src/rules/ruleReferences.test.ts` and the reference-liveness cases in
`evaluateConditions.test.ts` — live set renders, a key outside it is a rule error, an empty set
fails closed, an omitted set fails closed too (nothing was confirmed). The renderer tests use
`data.*` paths because rules are now checked against the real lens at evaluation.
json-rules: `test/lens.ruleSourceValues.test.ts` (10).

## Adversarial round (same day, 4 agents, live-DB probes)

Every confirmed finding was fixed in-branch and pinned by a test:

- **The extraction surface was a strict subset of the evaluation surface** — FK-column spellings
  (`tagId`, `organizationId`), undeclared relations (`recipient.tags`), and deep paths all
  evaluated at render while registering zero edges: the vacuous-`none` failure this primitive
  exists to kill. Closed structurally, not by whitelist: the narrowing is now `mapDefaults` —
  a source on each referenceable model's `id` answers **wherever the model appears** (json-rules
  2.20.0 resolves `mapDefaults` sources via `walkLensPath`), and `omitForeignKeys` drops every FK
  column from the vocabulary so the FK spelling does not exist to be written.
  The save path runs `checkRuleAgainstLens` on every rule, so an FK spelling or a typo path is
  refused at save, and any relation path to a referenceable id is a registered edge.
- **The save race, fenced with `db.findForUpdate`** (extended to take `{ id: { in } }`, where an
  empty list locks nothing rather than the whole table): the save gate locks the referenced rows
  before reading liveness, so a save can no longer commit an edge to a row a concurrent
  transaction is deleting. This is the only lock left — with nothing materialised there is no
  second writer to lose an update against.
- **The gate validates the delta, not the document**: a pre-existing dead reference no longer
  freezes its owner — edits that keep it are allowed and the projection stays truthful; only a
  *newly added* dead reference is a 422. Archived owners need no repair pass on restore, because
  there is no projection to have gone stale while they were away.
- **Render**: rules evaluate over the **nested** `{ sender, recipient, data }` object (dotted
  to-one paths resolve; the one-level flattening could not); a rule that requires an unsupplied
  binding is a rule error, never a match; an unterminated `{{#if}}` is
  reported and suppressed instead of shipping raw rule JSON in the email body; a malformed
  nested marker can no longer let a `{{/if}}` inside a JSON string bisect the outer block.
- **Hard delete**: the client path is *prevented* (`preventHardDelete`); the purge/redact path
  `SET NULL`s the referenced FK and needs no companion call — the edge stays, `targetId` still
  names the row, and the null FK is what the read calls `purged`.

Known limitations, deliberately not papered over:

- **Two lenses own the two halves.** The per-template `recipientLens` (what data the recipient
  object carries) and `emailRuleNarrowing` (what rules may say) are declared independently. A
  rule at a declared source whose recipient data lacks the relation throws at render and fails
  **closed** through `onError` (DLQ under `fail`) — safe but noisy. The real fix is deriving one
  from the other; that is INFRA-017/018's authored lens.
- **A dotted path crossing a to-many** (`recipient.spaceUsers.space.id`) registers its edge but
  never matches under `check` (`readOwnPath` does not traverse arrays). `checkRuleAgainstLens`
  deliberately accepts the spelling today, so refusing it is a json-rules semantics decision
  (INFRA-019 target sharp edges) — author membership rules as relation nodes; the canonical
  spelling is gated, documented, and what every test uses.
- `sender.*` / `data.*` rules are authorable and structurally unregisterable (Json boundary):
  an id named through the opaque payload gets no edge, no gate, no staleness. Inherent to
  opaque payloads; say it in authoring docs.

## Rulings (Aron, 2026-08-31, on Zealot #2116)

1. False polymorphism, not a bare pair — typed FKs on both ends, cascade on the referenced side.
2. `targetModel` is per edge, from the extraction; a constant is the column being decorative.
3. Edges hard-delete and have no lifecycle. deletedAt-awareness is on the joins and on the
   staleness trigger, never on the edge.
4. Legacy rows outside the id'd rule system (Zealot's ~10.8k `workflowJSON.autoApproveConfig`)
   are not backfilled; the one scanner protecting them survives with a KNOWN-BROKEN block on it.
5. Email `componentSlugs` stays as it is. A component reference resolves by **slug through the
   owner cascade** at read time — an org adding an override `header` changes what every template in
   that org resolves without touching either row. An id edge persisted at save would be wrong the
   moment the cascade changes. Only id-addressed references ride this table.

## Rulings (Aron, 2026-09-04 → 2026-09-08)

6. Edges are written by a service from the save path; the only hook is on the referenced side and
   copies one scalar across one hop. No owner-side hook, no projection.
7. Staleness is asked, not stored. Degraded is a function of the current lens and the rows the
   rule names; nothing is computed ahead of time and nothing thaws.
8. Save is always valid: a rule that cannot be evaluated correctly cannot be saved. Leaving an
   existing rule untouched is fine.
9. Existing state is never touched by a degraded rule — members stay members, approvals stand,
   matches stand. What stops is new evaluation.
10. Every surface evaluates stored rules through one wrapper with two arms, so the fallback is
    declared where the rule is used and cannot be forgotten. It lives in `packages/shared`
    because it is pure, and both the email package and Zealot's api consume it.

## Ruling (Aron, 2026-09-10) — two failure paths, nothing else

Zealot's `branchOnRuleHealth` (ZLT-4444 / #2252) asked three questions: vocabulary, dynamic, missing. The
template keeps two:

1. **Bindings.** A `{ bind }` leaf carries an optional flag (`bindOptional`, json-rules 2.22.0).
   Without it the binding is required, and an absent required binding fails the rule. An absent
   optional binding resolves to `null` and the rule is evaluated as written — the leaf is never
   pruned, because pruning would flip `in {{bind}}` from "matches nothing" to "matches everything",
   the engine adding meaning to a bind.
2. **Gone data.** A row the rule names that no longer resolves marks the rule degraded, read off the
   `RuleReference` edges. Lens-vocabulary drift is the same validity failure with a different
   reason string, not a third kind.

"Dynamic" is gone: a value read through `path` / `bind` names no row, so the registry records no
edge for that leaf and evaluation is not refused for it. A bound value is valid exactly when its
binding is supplied, which the first path already decides.

## Ruling (Aron, 2026-09-30) — the owner takes its edges with it

A soft-deleted owner's rule is not evaluated, so its edges would only hold the referenced side and
count as degraded. `RuleReference` is in `HARD_DELETE_ON_TOMBSTONE`: tombstoning an owner hard-deletes
its edges. The target relations (`targetTag`, `targetOrganization`, `targetSpace`, `targetSegment`) are
`CASCADE_EXEMPT` — tombstoning a *named* row keeps the edges that name it, and
`ruleReference:target` stamps them. Segment is both, and gets both behaviours.

Reviving the owner regenerates its edges from the rule it holds now (`REGENERATE_ON_REVIVE` in the
cascade). It calls the owner's own generator — the one its save path calls (`syncSegmentEdges`,
email's `syncRuleReferences`) — with `'rebuild'`, which skips the admission gate, because the owner
is coming back rather than being authored. A target that was
soft-deleted while the owner was away gets an edge already carrying `targetDeletedAt`. A target
that was purged gets no edge: the client cannot write the null-FK shape only `SET NULL` produces, and
does not need to, since health reads references off the rule and the live set off the edges, so a
named row with no edge is never live. A revocation (`Session`, `Token`) has no regenerator and stays
gone. The contents an email owner's rules live in (`templateRuleContents` / `componentRuleContents`)
are one answer shared by save and revive, so a revived owner holds exactly the edges its last save
wrote. Zealot has the same shape (ZLT-5163).

## Zealot follow-through

#2116 (registry) and #2142 (backfill) merged 2026-09-08 — the same primitive on MySQL. The
consumer PRs, #2201 (frozen segments), #2216 (stale match filters) and #2217 (stale
auto-approval), each hand-roll the fork; the ruling on #2201 is to port all three onto `branchOnRuleHealth`,
drop the `reconcilePausedAt` / `matchFiltersStaleAt` columns and their thaw logic, and let the
reconcile sweep, the admin read and the approval path ask the same function. Zealot's degraded
set gains one reason the template has no use for yet — "names a segment whose own rule is
degraded" — which is the same question asked transitively over the segment graph.

## Not in scope

Tree composition (a rule evaluating another rule's tree — rejected on ZLT-4331). Depth caps. A
`referencesX` boolean on the owner. Migrating component references onto the table (ruling 5).
Transitive degradation — built on FEAT-021 (#105): `segmentRuleStates` closes over the owner's
edges. Tenancy of a reference — built on #105 as well: the lens narrowing's `where` alone decides
nothing at save (`checkRuleAgainstLens` is a vocabulary check), so `syncRuleReferenceEdges` takes
the lens's `sourceQueries` and refuses a newly named row the source's composed `where` does not
admit (`admitRuleReferences`). Email passes its owner-scoped lens; the segment gate
(`assertSegmentReferencesOwned`) still restates the same predicate by hand and should migrate.

## Related

- **INFRA-016** / **INFRA-017** / **INFRA-018** — serialized lenses, builder surface, lens builder;
  the authored email lens replaces `emailRuleLens.ts`'s hand-declared narrowing when it lands.
- **DB-001** — `db.txn` identity; the hook relies on running inside the caller's transaction.
- `apps/api/src/hooks/emailVersioning/hook.ts`, `packages/email/src/render/validateNoCycle.ts` —
  the reverse-walk and cycle-check precedents this generalizes.
- Zealot **ZLT-4441** / #2116, **ZLT-4444**, **ZLT-4331**; inixiative/json-rules#9 and 2.20.0.

## One generator for save and revive (2026-10-06, Aron's #141 review)

Revive had its own copy of the edge writer (`regenerateRuleReferenceEdges`, plus email's
`regenerateRuleReferences`). There is now one: `syncRuleReferenceEdges(owner, references, gate)`.
`gate` is `{ sources }` on a save (newly named rows must be live and in view) or `'rebuild'` on a
revive (no gate; dead targets are stamped, not refused). Both paths restamp kept edges and read
targets once, through `fetchRuleReferenceTargetsDeletedAtForUpdate` (which replaced `lockedLiveReferences` and the private
`targetStates`, the same locked query written twice).

## Hardening from Zealot ZLT-5169 / #2531 (2026-10-02)

Zealot's review of the same primitive found four holes the template shared; this branch closes them.

- **Rebuild restamps in place.** `regenerateRuleReferenceEdges` was delete-all + recreate, so an edge
  changed id on every revive. It is now the save path's set-diff plus a restamp of every kept edge
  against its target's current `deletedAt`: ids are stable and a second rebuild is a no-op.
- **Target stamps are read under `FOR UPDATE`.** A plain read races the target's own soft delete:
  the save sees the target live, the delete's referenced-side hook finds no edge to stamp, and the
  edge is written live against a dead row. `fetchRuleReferenceTargetsDeletedAtForUpdate` locks them.
- **Targets are locked in model-name order**, not the order the rule lists them, so two saves that
  name a Segment and a Tag the other way round cannot deadlock on each other.
- **Owner lock on rule saves.** The cycle check reads the owner's graph unlocked, so two saves that
  name each other each see a graph without the other's edge and both commit. `withOwnerLock(owner,
  'rules', save)` (`apps/api/src/lib/locks/withOwnerLock.ts`) serializes a segment's conditions
  save per owner: a Redis `makeLock` taken before the transaction, so it precedes every row lock;
  3s wait then 409. It rides INFRA-035's `acquire({ waitMs, onTimeout })`.
- **The soft-delete cascade is batched by stamp.** One write's rows are grouped by tombstone stamp
  and each child table is walked once per group; `REGENERATE_ON_REVIVE` takes the revived rows and
  rebuilds their edges with one owner read per model.

Tests: `apps/api/src/hooks/ruleReference/edgeConcurrency.test.ts` — a save racing the delete of the
row it names is refused and writes no edge; a drifted stamp is repaired with the id kept; a target
tombstoned behind the hooks is stamped in place and a second rebuild changes nothing; the owner lock
queues, lets other owners through, and 409s past the wait.

Not ported: Zealot's `backfillRuleReferences --execute/--verify` script (mission delete, rotateGroupID
and the admin hooks are Zealot-only). A template backfill would be a loop over
each owner's generator in `'rebuild'` mode; filed when a drift is observed.
