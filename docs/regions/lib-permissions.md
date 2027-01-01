<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# @inixiative/permissions: Warden knowledge (template)

**Routing:** Is this about the @inixiative/permissions library (v0.30.0) itself: SchemaMap (maps + bridges + permissions keyed by map:Model like db:User), makeRebacCheck (additionalRules, bridgeData, path attribution), ActionRule (string, { rel, action }, { rel, arrayOperator: "any", condition } down lists, { rule }, { any }, { all }, null, true), validateSchemaMap, validateActionRule, @permissions(hydrate: false | down: [...] | place: true) annotations, createPermissions / Permix (setup, setActor, getActor, setSuperadmin, entitlements, getJSON), EntitlementEntry / coversEntitlement / wellFormedEntitlements / entitlementProblem / pseudoRecordsOfEntitlement / pseudoRecordsBelowAnchor / delegate, makeHydrator (hydrate, hydrateMany, loadMany), createRelationLens, or toCondition reflections? Jobs: understanding or using @inixiative/permissions primitives directly.

## Glossary

**SchemaMap**
Single unified config (`maps`, `bridges`, `permissions`, optional `polymorphism`) consumed by `makeRebacCheck`, `validateSchemaMap`, and `validateActionRule`. Resources are keyed `<mapName>:<ModelName>` (e.g. `db:User`, `db:Artifact`).

**makeRebacCheck**
Factory building a bound ReBAC evaluator from a `SchemaMap` and optional `{ additionalRules }`; returns `(permix, { resource, record, bridgeData }, actionOrRule) => boolean`.

**ActionRule**
One authorization rule: action string, `{ rel, action }`, `{ rel, arrayOperator: 'any', condition }` (down-list walk), `{ rule: Condition }`, `{ any }`, `{ all }`, `true`, or `null`.

**AdditionalRules**
Hook callback `(resource, record) => Record<string, ActionRule>[]` passed to `makeRebacCheck` to merge external additive rules (such as template's `storedPermissionRules` / `tenantPermissionRulesAbove`).

**makeHydrator**
Hydration builder taking `{ mapName, fieldMap, loadMany }` and exposing `.hydrate(resource, record)` and `.hydrateMany(resource, records)`, recursively loading to-one relations and declared `@permissions(down)` lists.

**Permix / createPermissions**
Per-request authorization state created via `createPermissions`: holds direct grants, entitlements (`.entitlements(resource, action)`), actor (`.setActor`/`.getActor`), and superadmin flag (`.setSuperadmin`).

**EntitlementEntry**
Library entitlement shape `{ resource, anchor: { resource, id, path? }, where?, actions }`, validated by `entitlementProblem` / `wellFormedEntitlements` and checked for redundancy via `coversEntitlement`.

**pseudoRecordsOfEntitlement / pseudoRecordsBelowAnchor**
Stand-in record builders used to test entitlement grantability and submodel route authorization without a real persisted row (honoring `@permissions(place: true)`).

**@permissions(...) annotations**
Prisma doc-comment directives read strictly by the library: `hydrate: false`, `down: [a.b]` (1-jump list load plan), and `place: true` (pinning scalar discriminators on stand-in records).

**validateSchemaMap / validateActionRule**
Static validators checking every relation walk, `down` load plan, positivity, null-check safety, and cycle rules in schema or stored rules.

## 1. What this Warden covers

The `@inixiative/permissions@0.30.0` library APIs as installed in `template`: `SchemaMap`, `makeRebacCheck`, `ActionRule`, `AdditionalRules`, `validateSchemaMap`, `validateActionRule`, `createPermissions` / `Permix`, entitlements & delegation, `makeHydrator` (`hydrate` / `hydrateMany`), relation lenses, and `toCondition` reflections.

### When NOT to speak
- Template's concrete `schemaMap`, `db:*` rules, `tenantPermissionRules`, or `Record Access` -> `permissions-rebac`.
- Template's role hierarchy, `Entitlement` DB table, `changeEntitlements`, or Express/Hono validation middleware -> `permissions-roles` / `permissions-members`.
- Transition state machines (`@inixiative/transitions`) -> `lib-transitions`.
- FieldMap schema generation (`@inixiative/field-map`) -> `lib-field-map`.

## 2. The domain

`@inixiative/permissions@0.30.0` unifies RBAC, ABAC, ReBAC, and scoped Entitlements over a single `SchemaMap` backed by `@inixiative/field-map` and `@inixiative/json-rules`.

| Member | Use when | Not when |
|---|---|---|
| **`makeRebacCheck(schemaMap, opts)`** | Building the app's bound `check()` function (once in `packages/permissions/src/rebac/check.ts`) | Calling directly inside route controllers (use template's `check()` or `validatePermission`) |
| **`makeHydrator({ mapName, fieldMap, loadMany })`** | Wiring batched/cached hydration (`hydrate` and `hydrateMany`) | Writing custom recursive relation loaders |
| **`validateActionRule`** | Validating stored row `permissionRules` or `tenantPermissionRules` at write and read time | Runtime authorization checks (use `check()`) |
| **`pseudoRecordsBelowAnchor` / `pseudoRecordsOfEntitlement`** | Checking submodel creation/list routes or grantability before a row exists | Checking an existing hydrated record |

## 3. Everything that exists here, by class

### Class `lib-permissions`
- **makeRebacCheck** `@inixiative/permissions` [primitive] Build a bound ReBAC evaluator over a `SchemaMap` with optional `additionalRules` | Say: "create a rebac check function from schemaMap" | Use: `makeRebacCheck(schemaMap, { additionalRules: storedPermissionRules })` | Reach: `import { makeRebacCheck } from '@inixiative/permissions'`
- **makeHydrator** `@inixiative/permissions` [primitive] Build `hydrate` / `hydrateMany` loader following to-one FKs and `@permissions(down)` lists | Say: "hydrate records for rebac check", "batch hydrate many records" | Use: `makeHydrator({ mapName: 'db', fieldMap: prismaMap, loadMany })` | Reach: `import { makeHydrator } from '@inixiative/permissions'`
- **validateSchemaMap / validateActionRule** `@inixiative/permissions` [helper] Static validation of `SchemaMap` and stored `ActionRule`s | Say: "validate a stored permission rule" | Use: `validateActionRule(rule, { schemaMap, resource, action })` | Reach: `import { validateActionRule, validateSchemaMap } from '@inixiative/permissions'`
- **createPermissions / delegate / coversEntitlement / wellFormedEntitlements** `@inixiative/permissions` [primitive] Permix factory, delegate narrowing, and entitlement coverage helpers | Say: "create permix instance", "check if one entitlement covers another" | Use: `coversEntitlement(existing, candidate)` | Reach: `import { createPermissions, coversEntitlement } from '@inixiative/permissions'`

## 4. The specifics, in full

### Schema map, rules & kind builders

**Routing:** Is this about defining a SchemaMap, naming resources (map:Model), writing ActionRule definitions (string delegation, { rel, action }, list arm arrayOperator: "any", { rule }, any/all, boolean/null), supplied maps and bridges (actor:Acting, actor:<Model>, suppliedMapNamesOf), polymorphic kind rules (makeKindRules, ruleForEachKind, ruleKindIsOneOf, ruleActionThroughEachKind, ruleFieldEqualsPath), @permissions annotations (hydrate: false, down, pseudoField), null checks with rowKey exists, reachableFrom, or PermissionsEngineGlobals (permissions.idField)? Jobs: model permissions for a resource, declare supplied actor/context maps, write polymorphic fan-out rules, cross a to-many list relation, annotate Prisma fields for permissions, configure permissions.idField, compute pure action implication.

## Glossary

- **SchemaMap**: The single object (`{ fieldMaps, polymorphismRegistries?, bridges?, permissions }`) passed to every entry point so data shape and rules cannot drift.
- **resource**: A model of a non-supplied field map, always named `map:Model` (`db:Organization`, `crm:Account`) using json-rules' `endpointKey` spelling; names without `map:` throw.
- **ActionRule**: Serializable JSON permission algebra combining RBAC (`string`), ReBAC (`{ rel, action }`, list arm `{ rel, arrayOperator: 'any', condition }`), ABAC (`{ rule }`), boolean composition (`any`/`all`), and terminals (`boolean`/`null`).
- **supplied bridge**: A json-rules `SuppliedBridge` (no `on` join) whose far model's row is passed per check in `subject.bridgeData` and read by `{ rule }` on models matching its near endpoint.
- **supplied map**: A field map targeted by a supplied bridge (e.g., `actor`) or joined by key from another supplied map (e.g., `sec`); never holds record rules.
- **supplied model**: A model inside a supplied map (e.g., `actor:User`, `actor:Acting`) read as `<map>:<Model>.<column>` in `{ rule }`.
- **joined bridge**: A json-rules `JoinedBridge` (both endpoints carry `on`) either linking two record maps (walked by `rel`) or two supplied maps (read in `{ rule }`).
- **PolymorphismRegistry**: Per-map table of false-polymorphic models mapping model names to `{ axes: PolymorphicAxis[] }`.
- **PolymorphicAxis**: A discriminator definition `{ field, fkMap }` naming the kind column and the foreign-key columns each kind carries.
- **fan-out**: The standard polymorphic check shape (R-2026-11-19-15): `any` over kinds where each branch checks its own kind first, built by `makeKindRules`.
- **list arm (`ListCheck`)**: `{ rel, arrayOperator: 'any', condition }` crossing a declared to-many relation (`/// @permissions(down: [...])`) or a supplied list (`actor:User.sec:Device`).
- **pure delegation**: An action implying another unconditionally via a bare action string or a bare string arm of a top-level `any`, computed by `reachableFrom`.
- **`@permissions(...)` annotation**: Field-map metadata from Prisma doc comments supporting exactly three keys: `hydrate: false`, `down: [...]`, and `pseudoField: true`.
- **`permissions.idField`**: Global engine setting in `@inixiative/json-rules` `engineGlobals` (default `'id'`, e.g. `'uuid'`), typed by `PermissionsEngineGlobals`.

## 1. What this Warden covers

This Warden owns how an application describes its authorization domain as data: assembling `SchemaMap`, naming resources and supplied maps/bridges, writing `ActionRule` trees (including list arms, null-check positivity, and polymorphic fan-outs via `makeKindRules` / `ruleFieldEqualsPath`), declaring `@permissions(...)` field annotations, computing pure delegation with `reachableFrom`, and configuring `permissions.idField`.

**When NOT to speak:**
- Do not answer how checks execute at runtime, how `makeRebacCheck` / `makeRebacPaths` evaluate rules, cycle detection, memoization, `additionalRules`, or `PathLimitError` — defer to `running-a-check`.
- Do not answer how to validate schemas/rules, inspect relation lenses, or build rule-editor pickers (`validateSchemaMap`, `validateActionRule`, `lensesAtRow`, `relationHopsFrom`, `declaredListsOf`) — defer to `lenses-and-validation`.
- Do not answer how to set up `Permix`, install/narrow/deduplicate entitlements, run grant checks, build pseudo records, or resolve delegates (`createPermissions`, `makeCanGrantEntitlement`, `pseudoRecordsOfEntitlement`, `delegate`, `capAtRole`, `permixOf`) — defer to `entitlements-grants-and-delegation`.
- Do not answer how to hydrate records (`makeHydrator`, `prismaIncludeOfDown`), or internal repo layout/verb-ownership rules — defer to `hydration-and-library-architecture`.

## 2. The domain

Every entry point in `@inixiative/permissions` takes one `SchemaMap` combining four declarations:
1. `fieldMaps`: every `@inixiative/field-map` `FieldMap` keyed by map name (both record maps like `db` and supplied maps like `actor`, `sec`).
2. `polymorphismRegistries?`: keyed by record map name, then model name, giving `{ axes: PolymorphicAxis[] }`.
3. `bridges?`: a single list of `@inixiative/json-rules` `Bridge` objects. `resolvedSchemaMap` automatically partitions maps into record maps vs supplied maps and bridges into supplied vs joined bridges.
4. `permissions`: `Partial<Record<R, ResourcePermission>>` mapping `map:Model` resource names to `{ actions: Record<string, ActionRule> }`.

Action names are entirely app-defined; the library imposes no role or action vocabulary. Every `ActionRule` is plain JSON and positive by design (no deny rules, no negation operators).

### Sibling comparison: `ActionRule` arms

| Member | Use when | Not when |
| --- | --- | --- |
| `'manage'` (`string`) | Delegating to another action on the same resource (RBAC chain, e.g. `read: 'manage'`). | You need to hop to a parent row (use `{ rel, action }`) or test a column (use `{ rule }`). |
| `{ rel, action }` (`RelationCheck`) | Walking one or more to-one relations or a joined record bridge (dot-paths allowed, e.g. `'space.organization'` or `'crm:Account'`) and checking `action` on the target. | Crossing a to-many list (use `ListCheck`) or reading a supplied model (`actor:User` cannot be crossed by `rel`). |
| `{ rel, arrayOperator: 'any', condition }` (`ListCheck`) | Access turns on some child row in a declared list (`/// @permissions(down: [...])`) or a supplied list (`actor:User.sec:Device`) and the record has no to-one FK up. | The record holds a to-one FK itself (use `{ rel, action }`), or you want `all`/`none`/`empty`/`atLeast` (all other array operators are refused with code `arrayOperator`). |
| `{ rule: Condition }` (`RuleCheck`) | Testing scalar/enum columns on the record, its lens-visible parents, or supplied rows (`actor:User.id`) using positive `@inixiative/json-rules` predicates. | You want to check another resource's permissions/grants (use `{ rel, action }`) or express negation (not allowed; compose stricter positive rules with `all`). |
| `{ any: ActionRule[] }` / `{ all: ActionRule[] }` | Composing OR / AND branches over any mix of arms. | Nothing needed: a single arm needs no wrapper; `any: []` always denies, `all: []` always allows. |
| `true` / `false` / `null` | Terminal allow (`true`) or terminal deny (`false` / `null`, e.g. `own: null` granted only via permix table or row rules). | Action is omitted entirely (an unlisted action also denies, though `validateSchemaMap` flags references to unlisted actions). |

### Sibling comparison: bridge kinds in `schemaMap.bridges`

| Member | Use when | Not when |
| --- | --- | --- |
| Supplied bridge (no `on`, e.g. `[{ fieldMap: 'db' }, { fieldMap: 'actor', model: 'User' }]`) | Giving every check a per-request row (such as who is acting) via `subject.bridgeData`, readable in `{ rule }` at the near model or every model of the near map. | Far map holds records (has rules or starts a supplied bridge) or is absent from `fieldMaps` — refused. |
| Joined bridge between two record maps (both ends have `on`) | Crossing from one data source to another in a `{ rel: 'crm:Account', action }` walk, with far rows supplied in `subject.bridgeData`. | Walking an FK within one field map (use normal Prisma/field-map relations; nothing needed in `bridges`). |
| Joined bridge between two supplied maps (both ends have `on`) | Joining supplemental context rows (e.g. `sec:Device`) by key from a supplied model (`actor:User`), read in `{ rule }` or a supplied list arm. | One end is a record map and one end is a supplied map — refused (`bridgeHasOneEndSupplied`) so no chain leads from supplied rows into records. |

### Sibling comparison: polymorphic builders (`makeKindRules`) & `ruleFieldEqualsPath`

| Member | Use when | Not when |
| --- | --- | --- |
| `kind.ruleForEachKind(side, field, branches, at?)` | Different polymorphic kinds (or `actor:Acting` enum kinds) need different rules per branch; omitted kinds deny; branch value `true` checks kind only. | Every kind checks the exact same action through its own FK relation (use `ruleActionThroughEachKind`). |
| `kind.ruleActionThroughEachKind(resource, axisField, action, kinds?, at?)` | Every (or a subset of) kind on a resource axis delegates the same `action` through its registry-matched FK relation. | Some kinds have no relation (e.g. `default`, `User` matched by `ruleFieldEqualsPath`) and need custom branches (use `ruleForEachKind`). |
| `kind.ruleKindIsOneOf(side, field, kinds, at?)` | Guarding that a discriminator or supplied enum equals one of a set of declared kinds (1 kind → `equals`, >1 → `in`). | You also need per-kind sub-rules (use `ruleForEachKind`). |
| `ruleFieldEqualsPath(field, path)` | Comparing a record column to another path (e.g. `ownerId` to `actor:User.id`); wraps `exists(field)` beside `equals` because two missing values match. | Comparing a field to a literal value (literal comparisons fail on missing values; plain `{ rule: { field, operator: 'equals', value } }` needs no `exists`). |
| Plain `ActionRule` (no builder) | Non-polymorphic models or simple scalar/relation checks. | Checking a polymorphic model's kinds manually — hand-written kind strings miss typo checks against `polymorphismRegistries` / enum declarations. |

### Sibling comparison: `/// @permissions(...)` field annotations

| Member | Use when | Not when |
| --- | --- | --- |
| `hydrate: false` | On a to-one relation that is not part of ownership or breaks a schema cycle; excludes it from hydration and the relation lens. | On a field that also has `down` (throws) or a relation that rules need to walk/read. |
| `down: ['a.b', ...]` | On a to-many list relation crossed by a list arm; declares the exact one-jump-down to-one paths loaded under each item (`down: []` loads items only). | Implicit many-to-many lists (item must have exactly one FK back to parent) or paths that step back up the inverse FK (throws). |


---

### Running checks & path attribution

**Routing:** Is this about running a permission check (makeRebacCheck, makeRebacPaths, Subject, bridgeData, CheckOptions, PathsOptions, AdditionalRules, PermixLike), attribution paths (Admission, Chain, PathLimitError), row permissionRules, additionalRules, cross-source bridge hops, list-arm runtime evaluation, first-use freezing, cycle detection, or per-check memoization? Jobs: check if a holder can perform an action on a record, find which entitlement chains admitted a check, pass actor/bridge rows via bridgeData, wire tenant-level additionalRules, debug unexpected denies or cycle throws.

## Glossary

- **`makeRebacCheck`**: Builds a synchronous `RebacCheck<R>` returning `boolean`, stopping at the first admitting branch.
- **`makeRebacPaths`**: Builds a synchronous `RebacPaths<R>` running the exact same walk but collecting every admitting entitlement chain (`Admission[]`); throws `PathLimitError` past `limit` (default 20).
- **`Subject<R>`**: The check input `{ resource: R; record: Row; bridgeData?: Record<string, Row[]> }`.
- **`bridgeData`**: Per-check map keyed by `map:Model` supplying far rows for joined record bridges, supplied models (e.g. `'actor:User': [user]`), and joined supplied models (e.g. `'sec:Device': devices`).
- **`AdditionalRules`**: Callback `(resource, record) => readonly (Record<string, ActionRule> | null | undefined)[]` ORing external rule sets (e.g. tenant rules) alongside schema and row rules.
- **`permissionRules`**: Optional JSON field on a record (`Record<string, ActionRule>`) merged additively (OR) with the schema rule for that action.
- **`PermixLike`**: Minimal interface (`check`, optional `isSuperadmin`, optional `entitlements`) consumed by the check engine.
- **`Admission`**: One way a check succeeded: `readonly Chain[]` (`[]` for a direct/table/rule grant; multiple chains when an `all` combined delegated branches).
- **`Chain`**: `readonly (string | null)[]` of entitlement `ref` values from holder up to backing grantor (`null` for an entitlement without `ref`).
- **`PathLimitError`**: Error class thrown by `makeRebacPaths` when unique admissions exceed `limit`.
- **`withExactStrings`**: Runs every check with `@inixiative/json-rules` `string.caseInsensitive = false` and `string.fuzzy = false`, overriding any global app setting.
- **`assertMap`**: First-use gate that freezes `schemaMap.permissions` and `schemaMap.bridges` and throws on any map name, bridge, non-positive rule, or out-of-lens read problem.
- **footprint**: Set of remembered child node answers referenced by a memoized node answer during one check; a memoized answer is reused only while none of its footprint keys is on the active `visited` path.

## 1. What this Warden covers

This Warden covers everything that happens when executing a permission check or attribution walk at runtime: building and calling `makeRebacCheck` and `makeRebacPaths`, passing `Subject` and `bridgeData`, merging `record.permissionRules` and `additionalRules`, cross-source bridge hops, list-arm execution, first-use map freezing, cycle handling, and per-check caching.

**When NOT to speak:**
- Do not answer how to design `SchemaMap`, write `ActionRule` syntax, configure `makeKindRules`, or declare `@permissions(...)` annotations — defer to `schema-map-and-rules`.
- Do not answer how to pre-validate rules/maps before saving or boot, inspect lenses, or query editor hops (`validateSchemaMap`, `validateActionRule`, `lensesAtRow`, `relationHopsFrom`) — defer to `lenses-and-validation`.
- Do not answer how to create/populate `Permix`, install/grant/narrow entitlements, build pseudo records, or resolve delegates (`createPermissions`, `makeCanGrantEntitlement`, `pseudoRecordsOfEntitlement`, `delegate`, `permixOf`) — defer to `entitlements-grants-and-delegation`.
- Do not answer how to load records from the database (`makeHydrator`, `prismaIncludeOfDown`) or repo architecture/verb rules — defer to `hydration-and-library-architecture`.

## 2. The domain

Both `makeRebacCheck` and `makeRebacPaths` compile through one internal factory `makeWalker` (`src/core/walker.ts`) parameterized only by an `Algebra<T>` (`booleanAlgebra` vs `pathsAlgebra(limit)`). Because they share one walk, `paths(...).length > 0` holds if and only if `check(...)` is `true`.

### Evaluation order at one `(permix, resource, record, action)` node
1. **Superadmin short-circuit**: `permix.isSuperadmin?.()` returns `algebra.unit` (`true` / `[[]]`) immediately — AFTER `assertMap` and inline-rule validation have run, so invalid schemas throw even for superadmin.
2. **Direct table grant**: `permix.check(resource, action, recordId(record, idField))` checks id-keyed grant then resource-wide grant. In `check` this short-circuits; in `paths` it yields `[]` (direct admission) and continues walking for delegated admissions.
3. **Rule merge (OR)**: takes `schemaRule` (`schemaMap.permissions[resource]?.actions[action] ?? null`), validates and ORs `record.permissionRules?.[action]` and every matching rule from `additionalRules?.(resource, record)`.
4. **Entitlements (OR)**: if/after rules, `entitled()` checks held entitlements on `resource` whose actions imply `action` via `reachableFrom`, verifying `where` (within lens), `anchorRowReachedFrom` (with polymorphic kind check), and live recursive `evaluate` on `asOwner(owner)`.

### Sibling comparison: check entry points

| Member | Use when | Not when |
| --- | --- | --- |
| `makeRebacCheck(schemaMap, opts?)` | Guarding a request/route/mutation with a fast boolean allow/deny (short-circuits on first admission). | You need to know *which* entitlement refs admitted the check (use `makeRebacPaths`) or whether a writer may grant an entitlement (use `makeCanGrantEntitlement`). |
| `makeRebacPaths(schemaMap, opts?)` | Attributing, routing, or billing usage by the chains of entitlement `ref`s that admitted the action. | Normal authorization gates where a boolean suffices (`paths` explores all branches and costs what a denying `check` costs). |
| `permix.check(resource, action, id?)` | Only testing raw role table entries directly without relation walks, ABAC rules, or entitlements. | Almost all real authorization checks — `permix.check` ignores `SchemaMap` rules and entitlements completely. |
| `makeCanGrantEntitlement(schemaMap, opts?)` | Checking whether a writer may hand out an `EntitlementEntry` on a pseudo record. | Normal read/action checks on real records (use `makeRebacCheck`). |

### Sibling comparison: rule sources merged at check time

| Member | Use when | Not when |
| --- | --- | --- |
| `schemaMap.permissions[resource].actions[action]` | Baseline application policy for every row of a resource. | Per-record or per-tenant dynamic overrides. |
| `record.permissionRules[action]` | A single row widens access beyond the model's schema rule (e.g. per-document sharing rule). | Policy shared across all rows owned by a tenant (use `additionalRules`) or attempting to deny/restrict (always ORed; can only widen). |
| `CheckOptions.additionalRules(resource, record)` | App supplies extra rule sets dynamically per reached row (e.g. tenant-wide rules stored on owning orgs). | Adding an action not defined in the schema (if schema lacks the action, note `schemaRule` is `null`, though `additionalRules` is still validated via `validateActionRule`). |
| Installed entitlements (on `Permix`) | Delegated, anchor-scoped, live-owner-backed access handed from one holder to another. | Static row/tenant conditions without an owner chain. |

### Sibling comparison: cycle & loop behaviors

| Situation | Outcome | Why |
| --- | --- | --- |
| Same `(permix, row, resource, action)` revisited at **same `hops`** (schema/row self-delegation like `read: 'read'` or `a -> b -> a`) | Throws `Error('Cycle detected in permission graph: ...')` in `check`; contributes `[]` in `paths`. | A schema or rule bug, not valid data. |
| Same `(permix, row, resource, action)` revisited after **>= 1 relation hop** (cyclic hydrated data like `parent -> child -> parent`) | Denies (`algebra.none`), does NOT throw. | Cyclic data is valid; back-edge simply admits nothing. |
| Same `(row, resource, action)` revisited under a **different `PermixLike`** (entitlement owner walk) | Allowed; distinct `permixId` in visited key. | Owner re-walk legitimately checks the same record/action. |
| Same `(ownerPermix, row, resource, action)` already on `visited` (mutual grant loop: A owns B's entitlement, B owns A's) | Back-edge skipped (`algebra.none`), does NOT throw. | Grant data loops are data, not schema bugs; only chains reaching a real grant admit. |
| Same JS object reached as a **different resource** | Distinct visited key (includes `resource`). | Self-join or distinct resource view is not a cycle. |

### Error classes & throws at check time
- **`PathLimitError`** (`src/core/algebra.ts#PathLimitError`): thrown by `makeRebacPaths` when unique normalized admissions exceed `limit` (default `20`). Exposes `readonly limit: number`.
- **Map construction / first-use throws**: `makeWalker` throws immediately on `problemsOfMapNames` or malformed `@permissions` annotations. First check call freezes `permissions` and `bridges` and throws on `problemsOfBridges`, any non-positive/malformed schema rule (`schemaRuleIssues`), or any schema read outside the lens (`schemaIssuesRefusedOnFirstUse`).
- **Per-call throws**:
  - `subject.resource` missing `map:` or naming an unknown model of its map.
  - Inline `actionOrRule` object failing `validateActionRule` or out-of-lens read checks (frozen and cached per object reference + permissions + resource).
  - Stored `record.permissionRules[action]` or `additionalRules` rule failing `validateActionRule(rule, { schemaMap, resource, action, rowRules, additionalRules })` — **throws** `Error('a rule for `resource.action` stored outside the map is refused: ...')` rather than silently ignoring.
  - Self-delegation cycle (`hops` unchanged) in `makeRebacCheck`.

## 3. Everything that exists here, by class

### Class check-engine

- **makeRebacCheck** `src/core/check.ts#makeRebacCheck` [primitive] Builds `RebacCheck<R>` over a `SchemaMap<R>` with optional `{ additionalRules }`; returns boolean, short-circuiting on first admission | Say: "create the permission checker", "check if user can perform action on record" | Use: `const check = makeRebacCheck<Resource>(schemaMap, { additionalRules }); check(permix, { resource: 'db:Document', record, bridgeData }, 'read');` | Reach: `import { makeRebacCheck } from '@inixiative/permissions'`
- **RebacCheck** `src/core/check.ts#RebacCheck` [type] Function signature `(permix: PermixLike, subject: Subject<R>, actionOrRule: ActionRule) => boolean` | Say: "type of the rebac check function" | Use: `const run: RebacCheck<Resource> = makeRebacCheck<Resource>(schemaMap);` | Reach: `import type { RebacCheck } from '@inixiative/permissions'`


---

### Relation lenses & rule validation

**Routing:** Is this about validating a SchemaMap or ActionRule (validateSchemaMap, schemaRuleIssues, validateActionRule, ActionRuleContext, whyEntitlementWhereLeavesLens), building or inspecting relation lenses (lensesAtRow, lensesAtListItem, LensesAtRow, PositionUnderListItem), or querying valid hops and lists for a rule editor (relationHopsFrom, RelationHop, declaredListsOf)? Jobs: validate schema at boot/test, validate a tenant or row permissionRule before saving, check if an entitlement where reads outside the lens, power a rules-builder UI with valid fields/relations/lists, understand lens depth/size limits and error codes.

## Glossary

- **relation lens**: A `@inixiative/json-rules` `LensNarrowing` anchored at a resource whose `root.relations` spell every chain of followed to-one relations, never repeating a model on one chain.
- **`LensesAtRow`**: `{ resource, lens, rule, under? }` returned by `lensesAtRow` / `lensesAtListItem`; `lens` has record relations only (for `where` / paths), while `rule` also bridges to supplied models given to that resource (for `{ rule }`).
- **`PositionUnderListItem`**: `{ list, listRelation, prefix }` tracking where a walk stands inside a declared list's `down` tree.
- **`validateSchemaMap`**: Full boot/test validator checking map names, bridges, rule shapes, positivity, delegation cycles, lens reads, action existence, operator/enum fit, and row hydration size warnings.
- **`validateActionRule`**: Single-rule validator checking shape and positivity, and (with `ActionRuleContext`) cycles through schema/row/additional rules plus all reads outside the lens.
- **`schemaRuleIssues`**: Fast shape-and-positivity scan of all rules in `schemaMap.permissions` without field maps or cycle checks.
- **`whyEntitlementWhereLeavesLens`**: Checks whether an entitlement `where` reads anything outside the resource's plain `lens` (freezes `where` on first use), returning a message or `null`.
- **`relationHopsFrom`**: Returns the `RelationHop[]` (followed to-one relations and walkable record bridges) valid as the next `{ rel }` segment from a row or list item.
- **`declaredListsOf`**: Returns the field names on a resource annotated with `/// @permissions(down: [...])`.
- **`relationLensLimits`**: Internal lens bounds: `depth: 20`, `report: 1_000` (warning in `validateSchemaMap`), `refuse: 10_000` (throws).

## 1. What this Warden covers

This Warden owns static and pre-save validation of `SchemaMap`s, `ActionRule`s, and entitlement `where` conditions, the relation lens model (how `@inixiative/permissions` constructs `@inixiative/json-rules` lenses for rows, rules, and list items), validation error/warning codes, and the introspection helpers used by rule editors such as `rules-builder`.

**When NOT to speak:**
- Do not answer how to write `ActionRule` syntax, configure `SchemaMap`, or use `makeKindRules` — defer to `schema-map-and-rules`.
- Do not answer how `makeRebacCheck` or `makeRebacPaths` execute checks at runtime — defer to `running-a-check`.
- Do not answer how `entitlementProblem`, `wellFormedEntitlements`, `makeCanGrantEntitlement`, or `delegate` work — defer to `entitlements-grants-and-delegation`.
- Do not answer how `makeHydrator` loads rows from the database or how internal verbs are structured — defer to `hydration-and-library-architecture`.

## 2. The domain

The relation lens guarantees that **every path a rule reads is guaranteed to be loaded by `makeHydrator`** (or passed in `bridgeData` for supplied models). A read outside the lens cannot silently evaluate to `undefined` and misbehave: it is rejected by `validateSchemaMap`, `validateActionRule`, `whyEntitlementWhereLeavesLens`, and on first use of a check.

### Sibling comparison: validators

| Member | Use when | Not when |
| --- | --- | --- |
| `validateSchemaMap(schemaMap)` | Running in unit tests or at app boot to verify the entire `SchemaMap` (names, bridges, positivity, cycles, lenses, undefined actions, operator/enum fit, hydration size warnings). | Validating a single user-authored rule before saving (use `validateActionRule`) or an entitlement `where` (use `entitlementProblem` + `whyEntitlementWhereLeavesLens`). |
| `validateActionRule(rule, context?)` | Validating a stored `permissionRules` entry, a tenant `additionalRules` entry, a draft rule, or a rule kept outside the map (e.g. a transition guard, omitting `action`). | Checking the entire `SchemaMap` or undefined target action names (`validateActionRule` intentionally ignores missing action names because checks deny them rather than throwing). |
| `schemaRuleIssues(schemaMap)` | Checking only shape & positivity of every rule in `schemaMap.permissions` without needing field maps or cycle detection. | Full schema verification (use `validateSchemaMap`). |
| `whyEntitlementWhereLeavesLens(schemaMap, resource, where)` | Checking before saving an entitlement row that its `where` only reads columns/relations inside the resource's plain `lens` (no supplied rows, no unloaded relations). | Checking shape/positivity/anchor rules of the entitlement itself (use `entitlementProblem` first; `whyEntitlementWhereLeavesLens` assumes a well-formed `Condition`). |
| `entitlementProblem(entry)` | Checking structural validity of an `EntitlementEntry` without a `SchemaMap` (lives in `entitlements-grants-and-delegation`). | Checking whether `where` reads valid columns/relations of the `SchemaMap` (use `whyEntitlementWhereLeavesLens`). |

### Sibling comparison: lens & editor helpers

| Member | Use when | Not when |
| --- | --- | --- |
| `lensesAtRow(schemaMap, resource).lens` | Judging or authoring an entitlement `where` or a plain record path (record columns + followed to-one chains only; **no supplied models**). | Authoring a `{ rule }` inside an `ActionRule` that may read `actor:User.*` (use `.rule`). |
| `lensesAtRow(schemaMap, resource).rule` | Judging or authoring a `{ rule }` arm on a resource (record relations + supplied models bridged to that resource + supplied joined chains). | Authoring an entitlement `where` (supplied rows are forbidden in `where`). |
| `lensesAtListItem(schemaMap, resource, field)` | Authoring or judging rules inside a `ListCheck`'s `condition` (restricted to what `down` declares under an item; returns `null` if `field` is not a declared list). | Authoring rules directly on a top-level resource (use `lensesAtRow`). |
| `relationHopsFrom(schemaMap, at, walked?)` | Building a UI picker for the next segment of a `{ rel }` path (returns followed to-one relations and walkable joined bridges, flagged with `bridge: boolean`). | Listing to-many list relations for a list arm (use `declaredListsOf`). |
| `declaredListsOf(schemaMap, resource)` | Building a UI picker for the `rel` field of a `ListCheck` (`arrayOperator: 'any'`). | Listing to-one relations (use `relationHopsFrom`). |

### Sibling comparison: issue severity (check-time refusal vs `validateSchemaMap`)

| Issue category | Issue `code` | Refused by `check` on first use? | Reported by `validateSchemaMap`? |
| --- | --- | --- | --- |
| Map name / polymorphism / supplied-bridge errors | `lens` (at `$`) | Yes (throws at construction/first use) | Yes (stops before indexing rules) |
| Joined bridge with one supplied end | `lens` (at `bridges`) | Yes (throws on first use) | Yes |
| Malformed rule shape / disallowed `arrayOperator` / non-positive condition | `actionRule`, `arrayOperator`, json-rules codes | Yes (throws on first use) | Yes |
| Self/mutual delegation cycle on same record | `cycle` | Yes (throws on walk in `check`, and on stored/additional rule validation) | Yes |
| Read outside lens, unloaded relation, undeclared list, past `down`, bridge/list under item, bad resource name | `lens`, `relation`, `down` | Yes (throws on first use) | Yes |
| Reference to undefined action on target/same resource | `action` | No (denies at runtime) | Yes (`errors`) |
| Operator/enum mismatch reported by json-rules lens | `operator_kind_mismatch`, `value_not_allowed` | No (does not refuse check) | Yes (`errors`) |
| Row hydrates > 1,000 relations | `countRelationsOneRowHydrates` | No (throws only above 10,000) | Yes (`warnings`) |

## 3. Everything that exists here, by class

### Class schema-and-rule-validation

- **validateSchemaMap** `src/core/validateSchemaMap.ts#validateSchemaMap` [primitive] Validates an entire `SchemaMap` returning `ValidationResult & { warnings: ValidationIssue[] }` (`{ ok, errors, warnings }`) | Say: "validate the whole permissions schema map", "check schema map at boot or in tests" | Use: `const { ok, errors, warnings } = validateSchemaMap(schemaMap);` | Reach: `import { validateSchemaMap } from '@inixiative/permissions'`
- **validateActionRule** `src/core/validateActionRule.ts#validateActionRule` [primitive] Validates one `ActionRule` for shape + positivity (always), plus delegation cycles (when `context.action` given) and lens reads (when `context` given); returns `ValidationResult` (`{ ok, errors }`) | Say: "validate a row permissionRule before saving", "validate tenant additionalRules", "validate a transition guard rule" | Use: `validateActionRule(rule, { schemaMap, resource: 'db:Document', action: 'read', rowRules, additionalRules });` | Reach: `import { validateActionRule } from '@inixiative/permissions'`
- **ActionRuleContext** `src/core/validateActionRule.ts#ActionRuleContext` [type] Context `{ schemaMap: SchemaMap; resource: string; action?: string; rowRules?: Record<string, unknown> | null; additionalRules?: readonly (Record<string, unknown> | null | undefined)[] }` | Say: "context argument for validateActionRule" | Use: `const ctx: ActionRuleContext = { schemaMap, resource: 'db:Document', action: 'read' };` | Reach: `import type { ActionRuleContext } from '@inixiative/permissions'`
- **schemaRuleIssues** `src/core/validateSchemaMap.ts#schemaRuleIssues` [primitive] Returns `ValidationIssue[]` for every rule in `schemaMap.permissions` failing shape or positivity, with paths prefixed `resource.action` | Say: "check schema rule shapes and positivity without field maps" | Use: `const issues = schemaRuleIssues(schemaMap);` | Reach: `import { schemaRuleIssues } from '@inixiative/permissions'`
- **whyEntitlementWhereLeavesLens** `src/core/lens.ts#whyEntitlementWhereLeavesLens` [primitive] Returns an error string explaining why an entitlement `where` leaves `resource`'s plain lens, or `null` if valid; freezes `where` on first use | Say: "validate entitlement where against the relation lens", "check if entitlement where reads unloaded relations or actor" | Use: `const problem = whyEntitlementWhereLeavesLens(schemaMap, 'db:Integration', entry.where);` | Reach: `import { whyEntitlementWhereLeavesLens } from '@inixiative/permissions'`

### Class lenses-and-editor-introspection



---

### Permix, entitlements, grants & delegation

**Routing:** Is this about Permix setup and grants (createPermissions, Permix, GrantEntry, ActionState, SetupOptions, setSuperadmin, getJSON), entitlements (EntitlementEntry, Entitlement, Anchor, entitlementProblem, coversEntitlement, withoutRedundantEntitlements, delegatedWhere, grantsBelow), grant-time authorization and pseudo records (makeCanGrantEntitlement, CanGrantEntitlement, pseudoRecordsOfEntitlement, pseudoRecordsBelowAnchor), or delegation helpers (delegate, Delegation, capAtRole, Permissions, BuiltOwners, installPermissions, permixOf, wellFormedEntitlements)? Jobs: populate a holder permix, install or deduplicate entitlements, check if a writer may grant or narrow an entitlement, build pseudo records for grants or record creation, resolve token/integration delegation with full or ceiling, model cross-tenant licensing.

## Glossary

- **`Permix`**: Installed in-memory table created by `createPermissions()` holding role grants (`resource` / `resource:id`), owner-backed entitlements, and a superadmin flag.
- **`GrantEntry`**: Role-derived table entry `{ resource, id?, actions }` installed via `permix.setup` without an `owner`.
- **`EntitlementEntry`**: Delegated entry `{ resource, anchor, where?, actions, ref?, grantsBelow? }` installed via `permix.setup(entries, { owner })`; never enters the role table.
- **`Anchor`**: `{ resource, id, path? }` naming the record an entitlement acts from and the to-one relation path from the entitled record up to it (no `path` for self-anchor).
- **owner**: The `PermixLike` of whoever granted an entitlement, re-walked live on every check from the target record through the normal schema.
- **`grantsBelow: true`**: Positive mark set by the app on an unconditional (no `where`, no app-side lens) entitlement so grant Pass 1 may count it on real rows strictly above a granted record.
- **pseudo record**: Would-be record built by `pseudoRecordsOfEntitlement` or `pseudoRecordsBelowAnchor` below a hydrated anchor to test grants or creates; carries keys/parents/required scalar equals, never its own id key.
- **stand-in**: Intermediate synthetic parent row built between a pseudo record and its anchor; carries keys/parents plus any `@permissions(pseudoField: true)` values required by `where`.
- **`delegatedWhere`**: Canonical builder of a narrowed entitlement `where`: flat `all` of added conditions followed by the held `where`'s conjuncts kept whole and deduplicated.
- **`Permissions`**: Pure JSON data shape `{ entries: PermissionEntry[]; owner?: Permissions }[]` installed into a `Permix` by `installPermissions` / `permixOf`.
- **`delegate`**: Resolves a delegate's (token/integration) `Permissions` from its owner's via `full`, `ceiling` (via `capAtRole`), and/or its own `entitlements`.
- **`ceiling`**: Action a delegate's role maps to; `capAtRole` keeps only actions implied by both the ceiling and what the entry holds (drops owner's entitlements).
- **`wellFormedEntitlements`**: Filters an unknown stored value down to valid, non-redundant `EntitlementEntry[]`.

## 1. What this Warden covers

This Warden covers the entire authority lifecycle: installing grants and entitlements into `Permix`, validating/deduplicating/narrowing entitlements, checking grant-time authority with `makeCanGrantEntitlement` and `pseudoRecordsOfEntitlement` / `pseudoRecordsBelowAnchor`, modeling tenant boundaries (membership vs licensing), and resolving delegate chains via `delegate`, `capAtRole`, `installPermissions`, `permixOf`, and `wellFormedEntitlements`.

**When NOT to speak:**
- Do not answer how to write `SchemaMap`s, `ActionRule` arms, `makeKindRules`, or `@permissions` annotations (except how `pseudoField: true` populates stand-ins here) — defer to `schema-map-and-rules`.
- Do not answer how `makeRebacCheck` or `makeRebacPaths` execute general checks, `bridgeData`, or `PathLimitError` — defer to `running-a-check`.
- Do not answer how to validate schemas/rules or build editor lenses (`validateSchemaMap`, `validateActionRule`, `lensesAtRow`, `whyEntitlementWhereLeavesLens`, `relationHopsFrom`) — defer to `lenses-and-validation`.
- Do not answer how to hydrate records from the database (`makeHydrator`, `prismaIncludeOfDown`) or repo layout/verb rules — defer to `hydration-and-library-architecture`.

## 2. The domain

Grants and entitlements serve distinct jobs:
- **Grants** express role membership (installed directly in the permix table without an owner).
- **Entitlements** express delegated capabilities beyond a role, anchored at a record, optionally narrowed by `where`, and backed live by an `owner` `PermixLike`. Every read check verifies: (1) `anchorRowReachedFrom` reaches the anchor along `anchor.path` (checking polymorphic kind admission at every step), (2) `where` is inside the lens and holds on the record, and (3) `owner` still allows the **asked** action on that very record through the normal walk (with the request's `bridgeData`/actor).

### Sibling comparison: authority entries

| Member | Use when | Not when |
| --- | --- | --- |
| `GrantEntry` (`{ resource, id?, actions }`) | Installing a role-derived grant (e.g. membership at an org, or a user's `own` on its own `db:User` row). | Delegating access backed by another holder's live authority (use `EntitlementEntry`). |
| `EntitlementEntry` (without `grantsBelow`) | Handing out scoped/lensed/conditional access backed by an owner; may be passed on only as a copy or narrowing (Pass 2). | Holder needs to mint new entitlements on child resources below the anchor (requires `grantsBelow: true`). |
| `EntitlementEntry` with `grantsBelow: true` | App-verified unconditional entitlement (no `where`, no app-side lens) that should act like a role on real rows strictly above a newly granted child resource. | Entry has a `where` (refused by `entitlementProblem`) or an app-level lens/restriction that would otherwise be stripped when granting below. |

### Sibling comparison: `delegate` modes

| Member | Use when | Not when |
| --- | --- | --- |
| `{ full: true }` | Delegate holds the owner's entire permissions live, including the owner's own entitlements. | Delegate should be restricted to a role ceiling or specific entitlements. |
| `{ ceiling: 'operate' }` | Keeping the owner's role grants at or below `ceiling` by `reachableFrom` (`capAtRole`); automatically drops the owner's entitlement groups. | Delegate needs the owner's entitlements (only `full` carries them). |
| `{ entitlements: [...] }` | Granting explicit entitlements backed live by the owner's `Permissions` (can combine with `ceiling`). | Unvalidated DB JSON (filter with `wellFormedEntitlements` first). |
| `{}` (nothing set) | Intentionally empty permissions (silence never widens). | — |

### Sibling comparison: pseudo record builders

| Member | Use when | Not when |
| --- | --- | --- |
| `pseudoRecordsOfEntitlement(schemaMap, entry, hydratedAnchor)` | Building the stand-in records to pass into `makeCanGrantEntitlement(writer, entry, record)`; validates `entry` via `entitlementProblem`, checks `recordId(anchor) === entry.anchor.id`, copies own-column literal `equals`, strips `idField()`, returns `null` if invalid or empty. | Checking a record about to be created outside an `EntitlementEntry` (use `pseudoRecordsBelowAnchor`). |
| `pseudoRecordsBelowAnchor(schemaMap, resource, path, anchorResource, anchor, where?)` | Building would-be child records below an anchor for a create check or custom check; returns `Row[]` (`[]` if path invalid). | Checking an `EntitlementEntry` (use `pseudoRecordsOfEntitlement`, which also validates the entry, applies own-column `equals`, and omits `idField()`). |

### Sibling comparison: tenant boundaries

| Pattern | Use when | Not when |
| --- | --- | --- |
| Membership (`GrantEntry` on `db:Organization`) | Actor acts *as* / on behalf of the tenant. | Tenant is licensing/delegating specific actions on its own resources to an outside org. |
| Cross-tenant delegation (`EntitlementEntry` owned by tenant's table) | Tenant hands out actions on resources it owns (e.g. distributor → vendor → buyer → member → token); revoking any link stops everything downstream live. | Holder is an internal member of that tenant. |

### Sibling comparison: entitlement validation & cleanup

| Member | Use when | Not when |
| --- | --- | --- |
| `entitlementProblem(entry)` | Checking one `EntitlementEntry`'s structural validity (anchor/path match, booleans, non-empty actions, `grantsBelow` rules, positive `where` with `rowKey`) without needing a `SchemaMap`. | Checking whether `where` reads valid columns/relations of a `SchemaMap` (pair with `whyEntitlementWhereLeavesLens`). |
| `wellFormedEntitlements(value)` | Sanitizing stored JSON from a DB column before passing to `delegate` or `setup`: drops non-objects, malformed entries, and redundant entries. | Surfacing exact validation error messages to a user (use `entitlementProblem`). |
| `coversEntitlement` / `withoutRedundantEntitlements` | Checking or stripping redundant entries before persisting a list (identical resource/anchor/where/`grantsBelow` where another entry holds all its actions). | Deduplicating entries with different `ref`s during `setup` (`setup` keeps distinct `ref`s separate; `coversEntitlement` ignores `ref`). |

## 3. Everything that exists here, by class

### Class permix-and-entries

- **createPermissions** `src/core/permix.ts#createPermissions` [primitive] Creates a `Permix<Action>` wrapper holding role grants, owner-backed entitlements, and a superadmin flag | Say: "create a permix instance", "build holder permissions table" | Use: `const permix = createPermissions<'read' | 'manage' | 'own'>(); await permix.setup([{ resource: 'db:Organization', id: 'o1', actions: { own: true } }]);` | Reach: `import { createPermissions } from '@inixiative/permissions'`
- **Permix** `src/core/permix.ts#Permix` [type] Wrapper type with `check`, `setup`, `entitlements`, `setSuperadmin`, `isSuperadmin`, `getJSON` | Say: "type of permix wrapper" | Use: `const p: Permix = createPermissions();` | Reach: `import type { Permix } from '@inixiative/permissions'`
- **GrantEntry** `src/core/permix.ts#GrantEntry` [type] Table grant `{ resource: string; id?: string; actions: ActionState<Action> }` | Say: "role grant entry shape" | Use: `const g: GrantEntry = { resource: 'db:Organization', id: 'o1', actions: { own: true } };` | Reach: `import type { GrantEntry } from '@inixiative/permissions'`
- **EntitlementEntry** `src/core/permix.ts#EntitlementEntry` [type] Delegated entry `{ resource, anchor, where?, actions, ref?, grantsBelow? }` | Say: "entitlement entry shape", "stored entitlement JSON" | Use: `const e: EntitlementEntry = { resource: 'db:Integration', anchor: { resource: 'db:Space', id: 's1', path: 'space' }, actions: { manage: true } };` | Reach: `import type { EntitlementEntry } from '@inixiative/permissions'`


---

### Hydration helper & library architecture

**Routing:** Is this about hydrating records before checking (makeHydrator, hydrate, hydrateMany, HydrateDeps, Hydrator, Down, DownPaths, hydrationLimits, prismaIncludeOfDown, PrismaIncludeOfDown), caching via loadMany, security guarantees of hydration, or about @inixiative/permissions repository boundaries (core vs helpers, test/layout.test.ts, docs/VERBS.md, test/verbs.test.ts, zero DB imports, comparison with SpiceDB/OpenFGA/Cedar/Oso/Cerbos/CASL/OPA, 1.0 reflection roadmap)? Jobs: build a Prisma/Redis hydrator, batch-hydrate a list of records, convert down to Prisma include, understand core-vs-helpers isolation, follow one-verb-one-owner rules when editing this repo, decide what stays in app code vs library.

## Glossary

- **`makeHydrator`**: Factory building `{ hydrate, hydrateMany }` for one field map (`{ mapName, fieldMap, loadMany }`), walking followed to-ones breadth-first layer by layer and attaching declared lists.
- **`loadMany`**: App-provided batched loader `(resource, wheres, down) => Promise<(Row | null)[]>` — the single database and cache seam (e.g. Redis `MGET` + Prisma `findMany`).
- **`Down` / `DownPaths`**: Nested relation-name map passed to `loadMany` describing a resource's `/// @permissions(down: [...])` declared lists and paths under each item (`{}` for leaf or no lists).
- **`prismaIncludeOfDown`**: Pure converter turning `Down` into a Prisma `include` object (or `undefined` when `down` is empty).
- **`hydrationLimits`**: Exported budget object `{ loads: 10_000 }` capping rows taken in per root record (scaled by `records.length` in `hydrateMany`).
- **ownership closure**: Every to-one relation owning its FK (`fromFields`) leading to a model in the map (and not `hydrate: false`), plus declared lists one jump down — loaded upfront so under-hydration cannot occur.
- **core vs helpers boundary**: Architectural split enforced by `test/layout.test.ts` — `src/core/` is the standalone library and never imports `src/helpers/`.
- **verb catalog (`@inixiative/permissions/docs/VERBS.md`)**: Contract enforced by `test/verbs.test.ts` requiring every exported function to be documented and restricting key internal operations to a single owning module.
- **reflection (1.0 roadmap)**: Planned compiler turning positive `ActionRule` trees into Prisma `where` and SQL queries for reverse lookups ("which records can I read?").

## 1. What this Warden covers

This Warden covers the optional hydration helper (`makeHydrator`, `prismaIncludeOfDown`, `hydrationLimits`, `loadMany` batching/caching/security contract) and the architectural boundaries of `@inixiative/permissions` itself (core vs helpers isolation, internal verb-ownership rules in `@inixiative/permissions/docs/VERBS.md` and `test/verbs.test.ts`, dependency/ORM boundaries, comparison against other authorization engines, and the 1.0 reflection roadmap).

**When NOT to speak:**
- Do not answer how to write `SchemaMap`s, `ActionRule`s, `makeKindRules`, or `@permissions(...)` annotation syntax rules — defer to `schema-map-and-rules`.
- Do not answer how `makeRebacCheck` or `makeRebacPaths` evaluate rules at runtime — defer to `running-a-check`.
- Do not answer how `validateSchemaMap`, `validateActionRule`, `lensesAtRow`, or `relationHopsFrom` work — defer to `lenses-and-validation`.
- Do not answer how `createPermissions`, entitlements, `makeCanGrantEntitlement`, pseudo records, or `delegate` work — defer to `entitlements-grants-and-delegation`.

## 2. The domain

`check` is purely synchronous and reads relation fields already present on the record. Rather than maintaining brittle per-action `include` objects that risk silent under-hydration denies, `makeHydrator` derives what to load directly from the same `FieldMap` that `SchemaMap` uses, loading the full ownership closure breadth-first in batched layers.

### Sibling comparison: hydration strategies

| Member | Use when | Not when |
| --- | --- | --- |
| `hydrate(resource, record)` | Checking one record (e.g. a single-resource route or mutation); internally delegates to `hydrateMany(resource, [record])`. | Checking a list of records in a loop (use `hydrateMany` to share caches and batch across all records). |
| `hydrateMany(resource, records)` | Checking a page/batch of records of the same resource; shares `loadedRows` and `hydratedRows` across all records and scales `hydrationLimits.loads` by `records.length`. | Records span different resources (call `hydrateMany` once per resource). |
| Custom / manual loading (no helper) | You already have your own loader or non-relation data source and guarantee every followed to-one and declared list in the lens is populated. | Standard Prisma/SQL apps — hand-maintained includes drift from schema rules. |
| `prismaIncludeOfDown(down)` | Implementing `loadMany` on Prisma (`findMany({ where, include: prismaIncludeOfDown(down) })`). | Using another ORM/client (read `down` directly — the hydrator itself imports no ORM). |

### Sibling comparison: repository responsibilities

| Layer | Owns | Never owns |
| --- | --- | --- |
| `src/core/` | `SchemaMap`, `ActionRule` algebra, `makeRebacCheck` / `makeRebacPaths`, `Permix`, entitlements, `makeCanGrantEntitlement`, pseudo records, `makeKindRules`, lenses, validation. | Imports from `src/helpers/` (forbidden by `test/layout.test.ts`), database clients, role definitions, action vocabularies, actor taxonomies. |
| `src/helpers/` | Optional `delegation/` (`delegate`, `capAtRole`, `installPermissions`, `permixOf`, `wellFormedEntitlements`) and `hydration/` (`makeHydrator`, `prismaIncludeOfDown`). | ORM/Prisma imports, DB connections, Redis clients, app-specific schemas. |
| Consuming app (e.g. `@template/permissions`, Kingdom, Zealot) | Prisma/Redis `loadMany`, role-to-grant mappings, action & role names, `actor` supplied map, policy for who may set `full` or `grantsBelow: true`, caching invalidation. | Re-implementing graph walks, lens checking, or entitlement narrowing. |

### Internal verb ownership (`@inixiative/permissions/docs/VERBS.md` & `test/verbs.test.ts`)

When modifying `@inixiative/permissions` itself, `test/verbs.test.ts` fails the build if these rules are violated:

| Operation / Pattern | Sole Allowed Owner(s) | Rule |
| --- | --- | --- |
| Reading `.models[...]` or `.fields[...]` | None in `src/` — use `@inixiative/field-map` (`modelOf`, `fieldOf`, `hasColumn`, `isScalarField`) | Every field-map read must be own-property via `@inixiative/field-map`. |
| Building `"${map}:${model}"` by hand | None in `src/` — use json-rules `endpointKey` / `parseEndpointKey` / `relationTargetOf` and `src/core/resourceNames.ts` | No hand-built `map:Model` template strings anywhere in `src/`. |
| Reading `.fromFields` | `src/core/relations.ts`, `src/core/permissionsAnnotation.ts` | Owning FK classification lives in one place. |
| Reading `annotations.permissions` | `src/core/permissionsAnnotation.ts` | Strict `@permissions(...)` parsing lives in one place. |
| Calling `validateRuleInLens` / `walkLensPath` | `src/core/lens.ts` | All json-rules lens evaluation lives in `lens.ts`. |
| Reading `.bridges` | `src/core/supplied.ts`, `src/core/schemaMapProblems.ts`, `src/core/resolvedSchemaMap.ts`, `src/core/walker.ts` | Bridge classification and freezing live in these four files only. |
| Calling `Object.freeze` | `src/core/freezeThenJudgeOnce.ts` | Freezing + memoizing judgement lives in one helper. |
| Any new exported function | Must be listed in `@inixiative/permissions/docs/VERBS.md` | `test/verbs.test.ts` checks `Object.keys(api)` against `@inixiative/permissions/docs/VERBS.md`. |

## 3. Everything that exists here, by class

### Class hydration-helper

- **makeHydrator** `src/helpers/hydration/hydrate.ts#makeHydrator` [helper] Creates `{ hydrate, hydrateMany }` for one `FieldMap` (`{ mapName, fieldMap, loadMany }`); throws if `mapName` is empty or contains `:`, or when asked to hydrate a resource not in `mapName` | Say: "create a record hydrator", "load ownership closure before check", "batch hydrate records with loadMany" | Use: `const { hydrate, hydrateMany } = makeHydrator({ mapName: 'db', fieldMap: prismaMap, loadMany });` | Reach: `import { makeHydrator } from '@inixiative/permissions'`
- **HydrateDeps** `src/helpers/hydration/hydrationRun.ts#HydrateDeps` [type] `{ mapName: string; fieldMap: FieldMap; loadMany: (resource: R, wheres: readonly Row[], down: Down) => Promise<readonly (Row | null)[]> }` | Say: "arguments to makeHydrator", "loadMany signature" | Use: `const deps: HydrateDeps<Resource> = { mapName: 'db', fieldMap: prismaMap, loadMany };` | Reach: `import type { HydrateDeps } from '@inixiative/permissions'`
- **Hydrator** `src/helpers/hydration/hydrationRun.ts#Hydrator` [type] `{ hydrate: (resource: R, record: Row) => Promise<Row>; hydrateMany: (resource: R, records: readonly Row[]) => Promise<Row[]> }` | Say: "return type of makeHydrator" | Use: `const hydrator: Hydrator<Resource> = makeHydrator(deps);` | Reach: `import type { Hydrator } from '@inixiative/permissions'`
- **Down** `src/helpers/hydration/hydrationRun.ts#Down` [type] `{ [listField: string]: DownPaths }` — declared lists on a resource passed to `loadMany` (`{}` if none) | Say: "down argument passed to loadMany", "declared list tree type" | Use: `const loadMany = (res: string, wheres: readonly Row[], down: Down) => ...;` | Reach: `import type { Down } from '@inixiative/permissions'`
- **DownPaths** `src/helpers/hydration/hydrationRun.ts#DownPaths` [type] Recursive `{ [relation: string]: DownPaths }` representing nested to-one paths under a list item (`{}` at leaf) | Say: "nested relation paths under a list item" | Use: `const paths: DownPaths = { member: { user: {} } };` | Reach: `import type { DownPaths } from '@inixiative/permissions'`
- **hydrationLimits** `src/helpers/hydration/hydrationRun.ts#hydrationLimits` [primitive] Constant `{ loads: 10_000 }`: max rows taken in per root record (counting loaded rows, list items, and rows under list items) before throwing | Say: "maximum row hydration budget", "hydrationLimits.loads" | Use: `hydrationLimits.loads // 10000` | Reach: `import { hydrationLimits } from '@inixiative/permissions'`
- **prismaIncludeOfDown** `src/helpers/hydration/prismaIncludeOfDown.ts#prismaIncludeOfDown` [helper] Converts `Down` into a Prisma `include` object (leaf becomes `true`, non-leaf becomes `{ include }`), or `undefined` when `down` is empty | Say: "convert down to Prisma include", "build Prisma findMany include from down" | Use: `delegate.findMany({ where, include: prismaIncludeOfDown(down) })` | Reach: `import { prismaIncludeOfDown } from '@inixiative/permissions'`
