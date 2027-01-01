<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Rules Builder library (@inixiative/rules-builder): Warden knowledge (template)

**Routing:** Is this about the @inixiative/rules-builder library (v0.35.0): lens sources/views/surfaces, RuleBuilder / ConditionTree, decoration (facets, presets, selectors), ValueEditor / CategorizationBuilder / EntitlementBuilder, or PermissionRuleBuilder / TransitionBuilder components installed in packages/ui and packages/email? Jobs: embedding or customizing visual rule, entitlement, permission, or transition editors from @inixiative/rules-builder.

## Glossary

**@inixiative/rules-builder**
Installed UI library (`^0.35.0` in `@template/ui` and `@template/email`) providing visual builders over `@inixiative/json-rules@4.8.0` lenses, conditions, values, categorizations, entitlements, permissions, and transitions.

**LensSource / LensView / LensSurface**
Abstractions adapting a `@inixiative/json-rules` lens into field pickers, option sources, and decorated UI surfaces.

**RuleBuilder / ConditionTree**
Core visual editors for nested `all`/`any`/`not` and field-operator-value `json-rules` conditions.

**EntitlementBuilder / PermissionRuleBuilder / TransitionBuilder**
Higher-level visual editors targeting `@inixiative/permissions` and `@inixiative/transitions` rule shapes.

## 1. What this Warden covers

The `@inixiative/rules-builder@0.35.0` library APIs installed in `packages/ui` and `packages/email`.

### When NOT to speak
- Template's app-level wrapper components, segment/email rule builders, and lens wiring -> `rules-builder`.
- Underlying `@inixiative/json-rules` runtime/grammar/lenses -> `json-rules`, `lenses`, `lens-usage`.

## 2. The domain

`@inixiative/rules-builder@0.35.0` consumes `@inixiative/json-rules@4.8.0` lenses and `@inixiative/field-map@0.1.2` metadata to render schema-aware visual rule editors without hardcoding fields.

## 3. Everything that exists here, by class

### Class `lib-rules-builder`
- **@inixiative/rules-builder** `packages/ui/package.json` [primitive] Visual rule, value, categorization, entitlement, permission, and transition builders (`^0.35.0`) | Say: "visual rule builder component", "entitlement builder UI" | Use: `import { RuleBuilder } from '@inixiative/rules-builder'` | Reach: `@inixiative/rules-builder`

## 4. The specifics, in full

### Lens sources, views and surfaces

**Routing:** Is this about what a builder can offer from a lens or how rules are serialized: RuleBuilderSource, NarrowingLayer, LensBuilderSource, turning relations on (root.relations, mapDefaults, withAllRelations), shipping a lens from server to client (builderSource), composing or resolving a view (composeNarrowed, resolve, createView, rawView, LensView, ViewAt, ViewVisit, viewRoot, viewAt, visitOf), listing fields and operators at a scope (describeScopeFields, describeModelFields, BuilderField, SurfaceOptions, targets, positive, rowKey, valueShapeForOperator), data-backed options (SourceValues, ResolveOptions, groupBy), splitting a lens scope into flat values and loop portals (lensScopeSurface, useLensScopeSurface, LensScope, LensValueOption, LensLoopOption), saving/parsing a rule with its source (SavedRule, stringifySavedRule, parseSavedRule), or package entry points (., ./schema, ./permissions)? Jobs: build a serializable schema payload for the frontend, turn on relations, inspect what columns/operators/options a path exposes, map operator shapes to UI inputs, build a template variable/loop picker, serialize or parse a saved rule.

## Glossary

- **RuleBuilderSource**: Serializable input to every builder hook: `{ maps, bridges?, mapName, model, narrowing? }` where `narrowing` is one `NarrowingLayer` or an outermost-first array of layers.
- **NarrowingLayer**: `Omit<LensNarrowing, 'parent'>` — a parent-less narrowing layer composed sequentially onto the base `Lens` by `composeNarrowed`.
- **LensBuilderSource**: The narrowed `RuleBuilderSource` returned by `builderSource(lens)`, containing projected `maps`, `mapName`, `model`, and a single `narrowing: { root }` spelling every visible path without clamps (`where`) or `bridges`.
- **LensView**: `{ lens, mapName, model, visit(at) }` — pairs the narrowed lens (the validation/coercion gate) with a memoized on-demand `visit(at)` lookup backed by json-rules `lensVisit`.
- **ViewVisit**: `{ mapName, model, fields }` — the exact `FieldMapEntry` map the lens exposes at a specific dotted path from the anchor.
- **ViewAt**: `{ view, at }` — a cursor pointing to a specific dotted path (e.g. `'User'`, `'User.orders'`) inside a `LensView`.
- **BuilderField**: The per-field descriptor emitted by `describeScopeFields` / `describeModelFields` carrying `kind`, `isList`, `isBridge`, `relation`, target-intersected `operators`, `options` / `groupBy` / `enumValues` / `enumLabels`, `acceptsSubPath`, `aggregatable`, and `compilesToPrisma`.
- **SurfaceOptions**: `{ targets?, positive?, rowKey?, labels?, valueLabels? }` configuring which operators and labels a field surface offers.
- **SourceValues**: Re-exported from `@inixiative/json-rules` — fetched distinct values for a narrowing's `sources` declarations, attached per-path by `resolve` / `createView`.
- **LensScope**: `{ values: LensValueOption[], loops: LensLoopOption[] }` returned by `lensScopeSurface` — single-row scalar/enum leaves flattened through to-one relations, separated from to-many loop portals.
- **LensValueOption**: `{ path, field, kind, label, isList, values?, acceptsSubPath? }` — the shared value-location atom used by value expressions, email/template pickers, and downstream tools.
- **LensLoopOption**: `{ path, at, field, label, relation }` — a to-many relation boundary where consumers open a nested scope via `lensScopeSurface(lens, { at: loop.at })`.
- **SavedRule**: `{ source: TSource, rule: Condition, sourceValues?: SourceValues[] }` — transport/storage envelope pairing a rule with its source binding and author-time sourced option sets.
- **Entry points**: Three exports in `package.json`: `.` (full main entry, no permissions runtime dep), `./schema` (sources, views, surfaces, `lensScopeSurface`, decorations), and `./permissions` (permission + transition builders requiring `@inixiative/permissions`).

## 1. What this Warden covers

This Warden covers everything that turns a `@inixiative/json-rules` lens or `RuleBuilderSource` into a `LensView`, `BuilderField[]` surface, `LensScope` (`values` + `loops`), operator `ValueShape`, or serialized `SavedRule`, plus the package's three entry points.

**When NOT to speak:**
- Do NOT speak for editing a `Condition` tree in React, `useRuleBuilder`, `useFilteredCollection`, `buildRoot`, descriptor node types (`GroupNode`, `LeafNode`, `ArrayNode`, `IfNode`), scope references (`$.`/`$$.`), or `RulePath` tree mutations — those belong to `rule-builder-and-condition-tree`.
- Do NOT speak for `Decoration`, hoisted facets (leaf/collection/branch), presets with `Variable` slots, `where` vs `defaultWhere`, `selectors`, `facetMode`, or `validateDecoration` — those belong to `decoration-facets-and-presets`.
- Do NOT speak for value expression editors (`buildValueExpressionRoot`), categorization editors (`buildCategorizationRoot`), or entitlement grant editors (`buildEntitlementGrantRoot`) — those belong to `value-categorization-and-entitlement-editors`.
- Do NOT speak for `usePermissionBuilder`, `useActionRuleBuilder`, `buildActionRoot`, `useTransitionBuilder`, `SchemaMap`, or `TransitionMap` — those belong to `permission-and-transition-builders`.

## 2. The domain

Since json-rules 4.8.0+, relations are **off by default**: a bare `RuleBuilderSource` with no `narrowing` exposes only its anchor model's columns. Turning relations on happens in the first narrowing layer via `root.relations` (spelled paths) or `mapDefaults[map].models[Model].relations` (model defaults, which json-rules grows as a tree visiting each model once at its nearest reach).

Views resolve visits **lazily on demand** through json-rules `lensVisit(lens, relPath, { sourceValues })` — nothing is enumerated up front. Crucially, the narrowed lens (`view.lens`) is always the validation/coercion/description gate. A model-keyed projection (`projectLens(lens, { by: 'model' })`) turns no relations on and unions columns across visits, so it is never the gate.

### Sibling comparisons: turning a schema or lens into a view/source

| Member | Use when | Not when |
| --- | --- | --- |
| `builderSource(lens, opts)` | Server has a composed/narrowed `Lens \| LensNarrowing` and needs a safe JSON `LensBuilderSource` to ship to a browser builder (strips `where` clamps and `bridges`, preserves per-path columns/enums/relations). | You already have a `RuleBuilderSource` on the client, or you need bridges/clamps to remain live on the object. |
| `composeNarrowed(source)` | You need the `Lens \| LensNarrowing` gate directly (e.g. to pass to `toSourceQueries`, `materializeSources`, `validateRuleInLens`, `coerceRule`). | You need path visits (`view.visit`) or `sourceValues` attachment — use `resolve`. |
| `resolve(source, { sourceValues })` | You have a serializable `RuleBuilderSource` (+ optional fetched `sourceValues`) and need a `LensView` for `buildRoot` or `describeScopeFields`. | You already have an in-memory `Lens \| LensNarrowing` — use `createView`. |
| `createView(lens, { sourceValues })` | You already hold a `Lens \| LensNarrowing` (for example `lensesAtRow(...).rule` or a caller's `predicateLens`) and need a `LensView`. | You only have a plain serializable `RuleBuilderSource` — use `resolve`. |
| `withAllRelations(source)` | You want a `RuleBuilderSource` whose first layer turns every relation on (anchor relations + model defaults + any paths spelled in later layers) while still letting later layers narrow it. | You want strict least-privilege narrowing where only explicitly listed relations are exposed. |
| `rawView(source)` | You want a `LensView` of a raw record (every column and relation turned on, no narrowing layers — e.g. transition predicates without a `predicateLens`). | You have narrowing layers or a permissions lens to respect. |
| **Nothing needed** | Passing `source` directly to `useRuleBuilder`, `useFilteredCollection`, `useValueExpressionBuilder`, or `useCategorizationBuilder` — those hooks call `resolve` internally. | Building a custom headless root with `buildRoot` / `buildValueExpressionRoot` / `buildEntitlementGrantRoot`, which require a `LensView`. |

### Sibling comparisons: describing fields and scopes

| Member | Use when | Not when |
| --- | --- | --- |
| `describeScopeFields(scope, opts)` | Authoring rules at one exact path (`viewRoot(view)` or `viewAt(scope, rel)`): reads only the columns, enum values, sourced options, and relations visible at that exact visit. | You only have a model-keyed `Lens` with no path view. |
| `describeModelFields(lens, mapName, modelName, opts)` | Inspecting raw maps or a `projectLens(..., { by: 'model' })` surface unioned across visits. | Authoring path-gated rules — prefer `describeScopeFields` so columns visible on one visit don't leak to another. |
| `lensScopeSurface(lens, opts)` / `useLensScopeSurface` | Building a variable/path picker or template editor outside the rule tree (email templates, value expression `source` paths): flattens to-one leaves into `values` and emits to-many boundaries as `loops`. | Building a condition rule picker (use `describeScopeFields`), or trying to emit dotted paths past to-many relations (json-rules 4 forbids paths through to-many lists). |

### Errors thrown

- `parseSavedRule(json)` throws `Error` on invalid JSON (via `JSON.parse`) or structural violations: `'SavedRule must be a JSON object'`, `'SavedRule.rule is required'`, `'SavedRule.source is required'`, `'SavedRule.sourceValues must be an array when present'`.
- `valueShapeForOperator(operator, family)` delegates directly to json-rules `getValueShape` and throws if the operator is unknown to the catalog.

## 3. Everything that exists here, by class

### Class lens-sources-and-views

- **RuleBuilderSource** `src/schema/surface.ts#RuleBuilderSource` [type] Serializable source payload (`maps`, `bridges?`, `mapName`, `model`, `narrowing?`) | Say: "builder source shape", "rule builder source config" | Use: `const src: RuleBuilderSource = { maps, mapName: 'app', model: 'User', narrowing }` | Reach: `import type { RuleBuilderSource } from '@inixiative/rules-builder'` (or `'@inixiative/rules-builder/schema'`)


---

### Rule builder and condition tree

**Routing:** Is this about owning or editing a json-rules Condition in React or via pure tree helpers: useRuleBuilder (value, root, lens, view, setCondition, validate, describe; options source, sourceValues, targets, positive, defaultValue, empty, onChange, labels, valueLabels, decoration, maxDepth), buildRoot, asRoot, asGroupRoot, descriptor tree nodes (BuilderNode, GroupNode, LeafNode, ArrayNode, IfNode, FieldControl, OperatorControl, ValueControl, AggregateControl, WindowControl, FacetModeControl, VariableControl, PickOption, ScopeOption), node guards (isGroupNode, isArrayNode, isAggregateNode, isIfNode), positive mode and rowKey validation, aggregate rules (sum, avg, pick, take: 1 vs list, scalar lists, orderBy/skip/take window, compilesToPrisma), $. / $$. / $$$. scope references, Json sub-paths, groupBy sibling partition pinning, in-memory collection filtering with useFilteredCollection (rows, data, checkOptions, caseInsensitive, fuzzy, rulesBuilder.filter.* engineGlobals), or pure path-addressed Condition edits (RulePath, RulePathSegment, getNode, setNode, removeNode, addRule, wrapInCompound, groupSiblings, unwrapCompound, normalizeGroups, withIds, stripMeta, trimEmptyGroups, switchGroupOperator)? Jobs: build a React rule editor UI, filter an in-memory array with a rule builder, render field/operator/value/aggregate/if controls, manipulate Condition JSON immutably by path.

## Glossary

- **BuilderNode**: Discriminated union `GroupNode | LeafNode | ArrayNode | IfNode` produced by `buildRoot`.
- **GroupNode**: `kind: 'group'` — compound `all`/`any` container with `operator`, `children`, `addRule`, `addGroup`, `canAddGroup`, optional `label`, `remove`, and decoration controls (`hoist`, `atomic`, `variables`, `facetMode`, `selectors`, `selectorClauses`, `setSelectorClause`).
- **LeafNode**: `kind: 'leaf'` — either a field comparison (`leafKind: 'field'`, with `field`, `operator`, `value`) or a boolean literal (`leafKind: 'boolean'`, with `literal`), plus `valid`, `scopes`, and `remove`.
- **ArrayNode**: `kind: 'array'` — represents both element array rules (`arrayOperator`, optional `count`) and aggregate rules (`aggregate: AggregateControl`), with nested `condition` and `filter` `GroupNode`s, optional `window: WindowControl`, `scopes`, and `valid`.
- **IfNode**: `kind: 'if'` — implication `{ if, then, else? }` with `if`, `then`, optional `else`, `addElse`, `removeElse`, `valid`, and `remove`.
- **AggregateControl**: Mode (`AGGREGATE_MODES`: `sum`, `avg`, `pick`), target-filtered `modeOptions`, related-column `field` picker (with `compilesToPrisma`), `operator`, and typed `value` control (`Pick<ValueControl, 'current' | 'shape' | 'kind' | 'options' | 'set'>`).
- **WindowControl**: `{ orderBy, orderByOptions, setOrderBy, take?, setTake, skip?, setSkip }` for ordered/sliced array and aggregate windows.
- **ScopeOption**: `{ prefix, label, options }` — enclosing or current-row scope references (`$.`, `$$.`, `$$$.`) with options already prefixed for direct `field.set` / `path.set`.
- **RulePath**: `RulePathSegment[]` where `RulePathSegment = number | 'if' | 'then' | 'else' | 'condition' | 'filter'` addressing any node in a `Condition` tree.
- **Editor metadata**: `_`-prefixed keys (`__id`, `__groupId`, `__facetId`) attached by `withIds` and `stampFacetIds` for React keys and session state, always stripped by `stripMeta` before `value` emits.
- **Partition pin**: Author-time narrowing of a `groupBy` sourced field's `options` and `enumValues` based on conjoined `equals` / `in` sibling clauses on its partition axes.
- **Positive gate**: `positive: true` (optionally with `SurfaceOptions.rowKey`) — offers only operators that cannot hold on a missing value, forbids array/aggregate/`if` rules, and validates leaves against the whole rule's `positiveIssues` so conjoined `exists` + null-check pairs validate properly.
- **useFilteredCollection**: Composes `useRuleBuilder` with in-memory `materializeSources` and `check()` filtering over `rows`, using `rulesBuilder.filter.caseInsensitive` and `rulesBuilder.filter.fuzzy` from json-rules `engineGlobals`.

## 1. What this Warden covers

This Warden covers authoring, validating, coercing, filtering, and manipulating `@inixiative/json-rules` `Condition` trees via `useRuleBuilder`, `useFilteredCollection`, `buildRoot`, the descriptor node types, and all pure tree/metadata helpers in `src/builder/` and `src/core/`.

**When NOT to speak:**
- Do NOT speak for constructing `RuleBuilderSource`, `builderSource`, `withAllRelations`, `resolve` / `createView` / `rawView`, `describeScopeFields`, `lensScopeSurface`, or `SavedRule` — those belong to `lens-sources-and-surfaces`.
- Do NOT speak for authoring or validating `Decoration` objects, facet resolution, `where` vs `defaultWhere`, preset templates/`Variable` validation, `writeSelectorClause`, or `matchFacet` internals — those belong to `decoration-facets-and-presets`.
- Do NOT speak for `useValueExpressionBuilder`, `useCategorizationBuilder`, `buildEntitlementGrantRoot`, or `ValuePath` helpers — those belong to `value-categorization-and-entitlement-editors`.
- Do NOT speak for `usePermissionBuilder`, `useActionRuleBuilder`, `buildActionRoot`, `useTransitionBuilder`, or `ActionRule` / `TransitionMap` trees — those belong to `permission-and-transition-builders`.

## 2. The domain

`useRuleBuilder` owns an internal working `Condition` tree stamped with stable React IDs (`withIds`) and session facet IDs (`stampFacetIds`), rebuilds a headless `BuilderNode` descriptor tree on each render via `buildRoot`, and emits a clean, coercion-stamped `value` via `coerceRule(stripMeta(trimEmptyGroups(tree) ?? { all: [] }), lens)`.

Every control action inside the descriptor tree is a pure closure that computes the next `Condition` using `src/core/tree.ts` helpers and calls `commit(next)`. Because `buildRoot` takes a `commit` callback and is completely pure, higher-level editors (value `if`s, categorization cases, entitlement `where`, permission `{ rule }` leaves, transition predicates) embed `buildRoot` directly without nesting hooks.

### Sibling comparisons: condition editors

| Member | Use when | Not when |
| --- | --- | --- |
| `useRuleBuilder(opts)` | Building a standalone React condition editor (segments, alerts, filters backed by server/DB queries). | You need to filter an in-memory array of rows directly, or you are embedding a condition inside another pure `build*Root` descriptor. |
| `useFilteredCollection(opts)` | Filtering an already-fetched collection in hand (`rows`) where sourced options materialize from `rows` and `data` is filtered in memory with `check()`. | The dataset lives in a database and rules will be compiled via `toPrisma` / `toSql` (use `useRuleBuilder` + server `toSourceQueries`). |
| `buildRoot(root, view, fields, maxDepth, commit, opts)` | Composing a condition editor inside a larger controlled/headless builder (e.g. inside `buildValueExpressionRoot`, `buildCategorizationRoot`, `buildActionRoot`, `buildEntitlementGrantRoot`) or running outside React. | You want React state management, automatic `resolve`, `coerceRule` on emit, and `validate`/`describe` helpers — use `useRuleBuilder`. |
| **Nothing needed** | Only reading/mutating a raw `Condition` JSON tree without descriptor controls — use pure `src/core/tree.ts` / `src/core/decorate.ts` functions directly. | You need field/operator options, validity, or UI callbacks. |

### Sibling comparisons: condition root normalizers

| Member | Use when | Not when |
| --- | --- | --- |
| `asRoot(cond, empty?)` | Seeding a top-level builder root: preserves a bare leaf, array rule, `if`, or boolean literal as-is, substituting `empty` (default `{ all: [] }`) only when `cond === undefined`. | You need a guaranteed `all`/`any` compound to append children into. |
| `asGroupRoot(cond)` | Normalizing an array rule's `condition` or `filter` sub-tree so it is always an `all`/`any` group (`X` → `{ all: [X] }`, `undefined` → `{ all: [] }`). | Normalizing a top-level condition that should remain a bare leaf or literal. |
| `normalizeGroups(cond)` | Deeply normalizing every nested array/aggregate `condition` and `filter` through `asGroupRoot` (matching the builder's canonical round-trip shape for path addressing and comparisons). | Only checking whether the top node is undefined. |

### Errors thrown

Pure tree mutators in `src/core/tree.ts` and `src/core/decorate.ts` throw `Error` on invalid paths or node shapes:
- `setNode`: `"setNode: path segment '<seg>' has no object to descend into"`, `"setNode: numeric segment <n> but node is not all/any"`.
- `removeNode`: `"removeNode: cannot remove the root"`, `"removeNode: parent path does not resolve"`, `"removeNode: parent is not all/any"`, `"removeNode: segment '<key>' is required and cannot be removed"` (only numeric indices and `'else'` are removable).
- `addRule`: `"addRule: parent must be an all/any compound"`.
- `wrapInCompound`: `"wrapInCompound: path does not resolve"`.
- `groupSiblings`: `"groupSiblings: parent must be an all/any compound"`, `"groupSiblings: no indices selected"`, `"groupSiblings: index out of range"`.
- `unwrapCompound`: `"unwrapCompound: path does not resolve"`, `"unwrapCompound: node is not an all/any compound"`, `"unwrapCompound: cannot dissolve a multi-child root"`, `"unwrapCompound: a single-slot parent can only take a single-child compound"`.
- `switchGroupOperator`: `"switchGroupOperator: not a compound"`, `"switchGroupOperator: node is not an all/any compound"`.

## 3. Everything that exists here, by class

### Class rule-builder-hook

- **useRuleBuilder** `src/builder/useRuleBuilder.ts#useRuleBuilder` [primitive] Headless React hook owning a `Condition` against a `RuleBuilderSource` | Say: "react rule builder hook", "edit json-rules condition in react" | Use: `const { value, root, lens, view, setCondition, validate, describe } = useRuleBuilder({ source, defaultValue })` | Reach: `import { useRuleBuilder } from '@inixiative/rules-builder'`


---

### Decoration: facets, presets and selectors

**Routing:** Is this about presenting a lens differently without changing the emitted rule: Decoration, Decor, Facet, FacetCondition, leaf/collection/branch/preset facets, fixed identity `where` vs editable `defaultWhere`, `kind` retyping an EAV value column, move-not-copy (consumedTopFields), relabeling models/fields/values (decorationSurfaceOptions, modelDecor, relabelRelations), hoisting and rehydrating saved rules (describeFacets, useFacetFields, matchFacet, stampFacetIds, facetId, scopedFacetId, branchFields, facetBranchScope, facetElementLeaf, whereConditions, leadingWhereCount, leadingIdentityCount), preset facets (`condition`, atomic nodes) with Variable slots (Variable, VariableSlot, isPreset, presetSeed, variableSlots), per-model facets (Decoration.models, modelFacets, scopedDecoration), declared inner `selectors` (selectorsApply, writeSelectorClause), the faceted/raw facetMode escape hatch, validateDecoration collision checking, or splitting a shared EAV/enrichment table into tagged multi-source slices (Salesforce vs Gong)? Jobs: hoist nested/bridged fields to the root picker, hide EAV filter boilerplate, create reusable rule presets with tunable parameters, add dropdown selectors inside a facet card, debug facet rehydration or collisions.

## Glossary

- **Decoration**: Presentational layer `{ facets, models?, labels? }` passed to `useRuleBuilder` / `buildRoot`; changes what the picker offers and how nodes render without altering lens security or engine semantics.
- **Decor**: `{ label?: string, icon?: string }` display metadata attached to facets, models, fields, or values.
- **Facet**: A named entry promoted into a scope's picker — either a **path facet** (`path`, resolved as leaf, branch, or collection) or a **preset facet** (`condition: FacetCondition`).
- **Leaf facet**: A path facet ending at a scalar/enum through zero or more to-one relations/bridges; emits `{ field: path }`.
- **Branch facet**: A path facet ending at a to-one relation (e.g. `account`); seeds a scoped `GroupNode` whose field picker emits `prefix.*` dotted paths (including nested to-ones and list relations).
- **Collection facet**: A path facet crossing one or more list relations; seeds nested `ArrayNode`s with `defaultWhere` operators at each boundary and fixed `where` + leaf at the destination model.
- **Preset facet**: A facet carrying `condition: FacetCondition` instead of `path`; inserts a complete rule as an `atomic` node with optional `Variable` slots.
- **FacetCondition**: `Templated<Condition>` — a `Condition` where any node carrying `field` (leaf or aggregate rule) may hold `variable: Variable` in its value-source position.
- **Variable**: `{ default?, options?, range? }` — the value domain of an editable slot inside a preset template (mutually exclusive with `value` / `path` / `bind`).
- **Fixed `where`**: Non-editable identity condition(s) on a collection/branch facet; placed leading in an `all` block and matched on rehydration.
- **`defaultWhere`**: Editable `ArrayOperator[]` traversal defaults (one per list boundary crossed, defaulting to `'any'`); never part of facet identity or `facetId`.
- **Canonical facet shape**: `{ all: [...where, ...selectorClauses, { all|any: rows }] }` — isolates identity clauses outside the trailing user-rows group so toggling `all`↔`any` can never corrupt identity.
- **`selectors`**: Declared inner dropdown fields (`{ field, label?, anyLabel? }[]`) on a branch or single-hop collection facet, hoisted as `selectorClauses` and written via `writeSelectorClause`.
- **`__facetId` / `facetMode`**: Session-only metadata pinning a node's facet id (`scopedFacetId`), or `null` when detached to `'raw'` mode; stripped by `stripMeta` before emit.
- **Move-not-copy (`consumedTopFields`)**: A bare single-segment path facet with no `where` removes its underlying anchor field from the raw root list so it appears once.

## 1. What this Warden covers

This Warden covers the entire `Decoration` subsystem in `src/schema/decoration.ts`: defining facets (leaf, collection, branch, preset + variables), relabeling models/fields/values, per-model facets (`Decoration.models`), `selectors`, session `__facetId` stamping and rehydration (`matchFacet`), and collision validation (`validateDecoration`).

**When NOT to speak:**
- Do NOT speak for `RuleBuilderSource`, narrowing layers, `builderSource`, `resolve`, `describeScopeFields`, `lensScopeSurface`, or `SavedRule` — those belong to `lens-sources-and-surfaces`.
- Do NOT speak for `useRuleBuilder` state/emit, `useFilteredCollection`, `buildRoot` core controls (`FieldControl`, `ValueControl`, `AggregateControl`, `WindowControl`, `IfNode`), scope refs, or `RulePath` tree mutators — those belong to `rule-builder-and-condition-tree`.
- Do NOT speak for `useValueExpressionBuilder`, `useCategorizationBuilder`, or `buildEntitlementGrantRoot` — those belong to `value-categorization-and-entitlement-editors`.
- Do NOT speak for `usePermissionBuilder`, `useActionRuleBuilder`, or `useTransitionBuilder` — those belong to `permission-and-transition-builders`.

## 2. The domain

A `Decoration` is strictly presentational. Every emitted rule is plain json-rules JSON with no facet metadata: reopening a saved rule recovers its facet cards deterministically via `matchFacet`. To guarantee deterministic rehydration, `validateDecoration` enforces that paths resolve, `defaultWhere` lengths match list boundaries, preset seeds and options are lens-admitted, preset slot sets do not cross ambiguously, and sibling facets on the same target have prefix-free fixed `where` blocks.

### Sibling comparisons: the four facet shapes

| Member | Use when | Not when |
| --- | --- | --- |
| **Leaf facet** (`path` → scalar/enum) | Hoisting a to-one or bridged column (e.g. `salesforce:Contact.arr`, `account.industry`) directly into the root picker as a single field. | Path crosses a list relation (use collection), or you want `where` / `defaultWhere` (forbidden on leaves). |
| **Branch facet** (`path` → to-one relation) | Grouping related fields of a to-one relation (`account`) under one named scoped `GroupNode` card with optional identity `where` or `selectors`. | You only want one scalar hoisted (use leaf) or the relation is to-many (use collection). |
| **Collection facet** (`path` → crosses list) | Hoisting a list relation or EAV/enrichment slice (`customFields.value` with `where: key='nps'` and `kind: 'Int'`) as a collapsed `ArrayNode`, or splitting one physical table into N tagged sources. | The rule is an aggregate rule (aggregates are never path facets — use a preset). |
| **Preset facet** (`condition: FacetCondition`) | Offering a pre-authored complete rule (including aggregates, multi-clause definitions, or server `{ bind }` rules) as an atomic card, optionally with tunable `Variable` slots. | The user should freely add arbitrary fields/rows inside the card (use branch/collection), or you want `selectors` (forbidden on presets). |
| **Nothing needed** (no `Decoration`) | Users should author directly against the anchor model's raw fields and traverse relations manually. | You need friendly curation, EAV hiding, relabeling, or presets. |

### Sibling comparisons: `where` vs `defaultWhere` vs `selectors` vs `Variable`

| Member | Use when | Not when |
| --- | --- | --- |
| `Facet.where` | Fixed, locked identity clauses that define what the facet *is* (e.g. `system='salesforce' AND key='nps'`); matched on rehydration and hidden from user rows. | The user should be able to edit the value in the UI, or security enforcement is required (security belongs in a lens narrowing `where`, never a decoration). |
| `Facet.defaultWhere` | Choosing initial `ArrayOperator`(s) (`any`/`all`/`none`, etc.) for each list boundary a collection path crosses; editable (behind `arrayOperator.hidden`), never identity. | On a leaf, branch, or preset facet. |
| `Facet.selectors` | Declaring editable inner dropdown clauses (e.g. survey `question`, badge `name`) on a branch or single-hop collection that stay hoisted above the rows group so `all`↔`any` toggles don't corrupt them. | On a preset (use `Variable`) or multi-hop collection (`selectorsApply` returns `false`). |
| `Variable` (inside `Facet.condition`) | Leaving specific value slots tunable on an otherwise locked atomic preset card (`{ default?, options?, range? }`). | On a path facet, or nested inside a rule's `value` property (inside `value` it is treated as literal JSON data). |

### Errors / warnings

- `validateDecoration(view, decoration)` returns `string[]` of human-readable violations (does not throw; empty array = valid).
- `useFacetFields` automatically runs `validateDecoration` in a `useEffect` when `process.env.NODE_ENV !== 'production'` and emits `console.warn('[rules-builder] invalid Decoration: ...')`.

## 3. Everything that exists here, by class

### Class decoration-facets

- **Decor** `src/schema/decoration.ts#Decor` [type] Display metadata `{ label?: string, icon?: string }` | Say: "label and icon metadata", "decor type" | Use: `const d: Decor = { label: 'NPS', icon: '📊' }` | Reach: `import type { Decor } from '@inixiative/rules-builder'` (or `'@inixiative/rules-builder/schema'`)
- **Decoration** `src/schema/decoration.ts#Decoration` [type] Full decoration config `{ facets, models?, labels?: { maps?, models?, fields?, values? } }` | Say: "rule builder decoration", "facets and labels config" | Use: `const dec: Decoration = { facets: [...], models: { Order: [...] }, labels: { fields: {...} } }` | Reach: `import type { Decoration } from '@inixiative/rules-builder'` (or `'@inixiative/rules-builder/schema'`)
- **Facet** `src/schema/decoration.ts#Facet` [type] Path facet (`path?`, `where?`, `defaultWhere?`, `kind?`, `selectors?`) or preset facet (`condition?: FacetCondition`) plus `Decor` | Say: "facet definition", "hoisted field or preset config" | Use: `const f: Facet = { path: 'customFields.value', kind: 'Int', label: 'NPS', where }` | Reach: `import type { Facet } from '@inixiative/rules-builder'` (or `'@inixiative/rules-builder/schema'`)


---

### Value, categorization and entitlement editors

**Routing:** Is this about editing computed value expressions, multi-case categorizations, or entitlement grants: buildValueExpressionRoot, useValueExpressionBuilder, VALUE_SHAPES, ValueNode (LiteralValueNode, SourceValueNode, AggregateValueNode, IfValueNode, ListValueNode), ValueShapeControl, ValueBuilderOptions, UseValueExpressionBuilderOptions, UseValueExpressionBuilder, expectedKind, coerceType literal stamping, bindings: false, acceptsType, ValuePath, ValuePathSegment, valueAt, setValueAt, issuePathOf, cleanValue, buildCategorizationRoot, useCategorizationBuilder, CategorizationNode, CategoryNode, CategorizationBuilderOptions, UseCategorizationBuilderOptions, UseCategorizationBuilder, cleanCategorization, match first/all, buildEntitlementGrantRoot, EntitlementGrantOptions, EntitlementGrantNode, OperationTreeNode, OperationChoiceNode? Jobs: build a derived-enrichment or computed-column editor, edit evaluateValue or categorize JSON in React, clean/coerce value expressions, build a Signet/entitlement grant editor with operation tree + positive where + narrowing.

## Glossary

- **VALUE_SHAPES**: Readonly array `['literal', 'source', 'aggregate', 'if', 'list']` matching json-rules `ValueExpressionShape`.
- **ValueNode**: Discriminated union `LiteralValueNode | SourceValueNode | AggregateValueNode | IfValueNode | ListValueNode` returned by `buildValueExpressionRoot`.
- **ValueShapeControl**: `{ value, options, set }` on every `ValueNode` to switch between allowed `VALUE_SHAPES` (clamped to `literal` / `source` at `depth >= maxDepth`).
- **LiteralValueNode**: `kind: 'literal'` — bare scalar or `{ value, coerceType? }` literal, automatically stamping `coerceType` for string inputs when `expectedKind` is `DateTime` or numeric.
- **SourceValueNode**: `kind: 'source'` — reads a row `path` (from `lensScopeSurface(view.lens).values`, never past a to-many list) or a named `bind` (when `bindings !== false`).
- **AggregateValueNode**: `kind: 'aggregate'` — reduces a list relation or scalar list using json-rules `VALUE_AGGREGATE_MODES` (including `count` and `pick`), embedding `buildRoot`'s `ArrayNode` for element condition, filter, and window without a comparison.
- **IfValueNode**: `kind: 'if'` — conditional value `{ if: Condition, then: ValueExpression, else?: ValueExpression }`, embedding `buildRoot` for `if` and recursive `ValueNode`s for `then` / `else`.
- **ListValueNode**: `kind: 'list'` — ordered list of `ValueNode` items with `addItem`, per-item `remove`, and `distinct` toggle (`{ list, distinct: true }` vs plain array).
- **ValuePath**: `ValuePathSegment[]` where `ValuePathSegment = 'then' | 'else' | number` addressing slots inside a `ValueExpression`.
- **CategorizationNode**: Headless descriptor for json-rules `categorize` — ordered `cases` (`CategoryNode[]`), `addCase`, `match` (`'first' | 'all'`), optional `default: ValueNode`, `type`, `accepted?`, `issues`, and full `description: CategorizationDescription`.
- **CategoryNode**: One categorization case with `id`, `index`, `if: BuilderNode`, `then: ValueNode`, case-level `issues`, `moveUp?`, `moveDown?`, and `remove`.
- **cleanValue / cleanCategorization**: Emit cleaners that strip editor metadata, coerce every nested condition via `coerceRule`, and stamp aggregates via `coerceValue`.
- **EntitlementGrantNode**: Headless descriptor for an entitlement grant's three optional parts: `operations` (`OperationChoiceNode[]`), `where` (positive `added: BuilderNode` beside read-only `held: Condition[]`), and `lens` (`value`, caller `validation`, `set`).
- **OperationTreeNode / OperationChoiceNode**: Structural input/output tree nodes matching Signet's `OperationNode` shape (`key`, `segment`, `leaf`, `children`), adding `offered`, `chosen`, `partly`, and `toggle?`.

## 1. What this Warden covers

This Warden covers the 0.34+ computation and evaluation editors in `src/values/` and `src/entitlements/`: editing json-rules `ValueExpression`s (`evaluateValue`), `Categorization`s (`categorize`), and three-part entitlement grants (`buildEntitlementGrantRoot`), plus `ValuePath` helpers and `cleanValue` / `cleanCategorization`.

**When NOT to speak:**
- Do NOT speak for `RuleBuilderSource`, `resolve`, `builderSource`, `describeScopeFields`, `lensScopeSurface` internals, or `SavedRule` — those belong to `lens-sources-and-surfaces`.
- Do NOT speak for standalone condition editing (`useRuleBuilder`, `useFilteredCollection`, `buildRoot` internals, `RulePath` mutators) — those belong to `rule-builder-and-condition-tree`.
- Do NOT speak for `Decoration`, facets, presets, `Variable` slots, or `selectors` — those belong to `decoration-facets-and-presets`.
- Do NOT speak for `usePermissionBuilder`, `useActionRuleBuilder`, `buildActionRoot`, or `useTransitionBuilder` — those belong to `permission-and-transition-builders`.

## 2. The domain

Added in 0.34 for Zealot's derived enrichments and Kingdom's Signet issuing, these editors follow one rule: **one headless pure `build*Root` per json-rules primitive**, nested wherever the grammar nests them, with thin `use*Builder` hooks wrapping them for React state.

- `buildValueExpressionRoot` embeds `buildRoot` for `if` conditions and aggregate element/window controls, delegates type inference to json-rules `inferValueType`, and places `describeValue` errors onto the exact node (matching `$` paths or claiming lens-gate row-path errors on the `source`/`aggregate` node that reads them).
- `buildCategorizationRoot` composes `buildRoot` (each case's `if`) and `buildValueExpressionRoot` (each case's `then` and the optional `default`), runs `describeCategorization`, and subtracts each value's own `describeValue` issues so only cross-case categorization errors (such as type disagreement across cases or a list under `match: 'all'`) land on the case/root.
- `buildEntitlementGrantRoot` has no React hook of its own (it is pure and caller-composed across three independent optional parts: Signet operation tree, positive `where` condition builder beside read-only `held` conditions, and grant narrowing validated by the caller).

### Sibling comparisons: choosing the right computation/grant editor

| Member | Use when | Not when |
| --- | --- | --- |
| `useValueExpressionBuilder` / `buildValueExpressionRoot` | Editing a single computed value (`evaluateValue`: literal, row path/bind, list aggregate, `if/then/else`, or list). | You need an ordered list of condition→value cases with `match: 'first' | 'all'` and `default` — use `useCategorizationBuilder`. |
| `useCategorizationBuilder` / `buildCategorizationRoot` | Editing a derived enrichment or rule-based classifier (`categorize`: ordered cases + `match` + optional `default`). | You only need a single boolean predicate (use `useRuleBuilder`) or a single value expression. |
| `buildEntitlementGrantRoot` | Authoring a Signet / entitlement grant (operations tree, added positive `where` conditions beside read-only `held` ones, and/or a grant `ModelNarrowing`). | Editing a permissions `SchemaMap` (`usePermissionBuilder`) or a general condition with negations/arrays (`useRuleBuilder`). |
| **Nothing needed** | Previewing a categorization or value expression against sample rows — rules-builder intentionally ships no preview runner; call your app's own evaluator (`evaluateValue` / `categorize` with your engine globals) so preview never disagrees with production. | Editing the expression structure. |

### Errors / edge handling

- None of the builders throw on mid-edit invalid expressions: `cleanValue` catches `coerceValue` errors and returns the cleaned tree so `describeValue` issues display cleanly; `inferValueType` errors map to `type: null`.

## 3. Everything that exists here, by class

### Class value-expression-editor

- **VALUE_SHAPES** `src/values/buildValueExpressionRoot.ts#VALUE_SHAPES` [primitive] Readonly tuple `['literal', 'source', 'aggregate', 'if', 'list']` of all value expression shapes | Say: "available value expression shapes", "value shapes constant" | Use: `VALUE_SHAPES` | Reach: `import { VALUE_SHAPES } from '@inixiative/rules-builder'`
- **buildValueExpressionRoot** `src/values/buildValueExpressionRoot.ts#buildValueExpressionRoot` [primitive] Pure builder producing a `ValueNode` descriptor tree from `(expression, opts)` with inferred types and `describeValue` issues placed on each node | Say: "build value expression tree", "headless value picker" | Use: `const root = buildValueExpressionRoot(expr, { view, fields, commit })` | Reach: `import { buildValueExpressionRoot } from '@inixiative/rules-builder'`
- **useValueExpressionBuilder** `src/values/useValueExpressionBuilder.ts#useValueExpressionBuilder` [primitive] React hook owning a `ValueExpression` over a `RuleBuilderSource` (`{ value, root, description, setValue }`) | Say: "react value expression editor hook", "computed value hook" | Use: `const { value, root, description, setValue } = useValueExpressionBuilder({ source, expectedKind })` | Reach: `import { useValueExpressionBuilder } from '@inixiative/rules-builder'`
- **ValueBuilderOptions** `src/values/buildValueExpressionRoot.ts#ValueBuilderOptions` [type] Options for `buildValueExpressionRoot` (`view`, `fields`, `maxDepth?`, `commit`, `bindings?`, `shapes?`, `expectedKind?`, `acceptsType?`, `surfaceOpts?`) | Say: "value builder options", "pure value editor options" | Use: `const opts: ValueBuilderOptions = { view, fields, commit, bindings: false }` | Reach: `import type { ValueBuilderOptions } from '@inixiative/rules-builder'`
- **UseValueExpressionBuilderOptions** `src/values/useValueExpressionBuilder.ts#UseValueExpressionBuilderOptions` [type] Options for `useValueExpressionBuilder` (`source`, `sourceValues?`, `defaultValue?`, `onChange?`, `bindings?`, `shapes?`, `expectedKind?`, `acceptsType?`, `surfaceOpts?`, `maxDepth?`) | Say: "useValueExpressionBuilder options", "value hook options" | Use: `const opts: UseValueExpressionBuilderOptions = { source, bindings: false, expectedKind: 'DateTime' }` | Reach: `import type { UseValueExpressionBuilderOptions } from '@inixiative/rules-builder'`


---

### Permission and transition builders

**Routing:** Is this about editing @inixiative/permissions or @inixiative/transitions schemas via @inixiative/rules-builder/permissions: SchemaMap (map:Model resources like db:User, supplied maps like actor:User), usePermissionBuilder (value, onChange, resources, actionsByResource, actionsOf, addResource, removeResource, addAction, removeAction, setAction, actionRoot), useActionRuleBuilder, buildActionRoot, ActionRuleNode (ActionLeafNode, ActionGroupNode, ActionRule, ActionRuleKind: rule, rel, list, delegate, any, all, allow, deny), RelControl, ListControl, permissions lenses (lensesAtRow, lensesAtListItem, relationHopsFrom, declaredListsOf, validateActionRule, permissions.idField), ActionPath helpers (actionKind, isActionGroup, childrenOfAction, defaultActionRule, getActionNode, setActionNode, addActionChild, removeActionNode), schema helpers (actionNamesByResource, setSchemaAction, removeSchemaAction), or useTransitionBuilder (TransitionMap, Action, Transition, Side, ToSide, SideKey, MergeStrategy: spread/deepMerge/append/appendUnique, emptyAction, predicateLens, predicateRoot, permissionRoot, mergeOf, setMerge)? Jobs: build a ReBAC/ABAC permission schema UI, edit an ActionRule tree, edit workflow state transitions and merge strategies.

## Glossary

- **`@inixiative/rules-builder/permissions`**: Dedicated sub-path entry point exporting all permission and transition builders; imports `@inixiative/permissions` (^0.30.0) at runtime (the main entry never does).
- **SchemaMap**: `@inixiative/permissions`'s single schema object (what `makeRebacCheck` and `validateSchemaMap` take), holding `fieldMaps`, `bridges`, and `permissions`.
- **Resource (`map:Model`)**: A map-qualified model key (e.g. `'db:User'`, `'db:Inquiry'`) or a bridge's far endpoint; models on supplied maps (`suppliedMapNamesOf(schemaMap)`, e.g. `actor:User`) are never resources.
- **ActionRule**: Re-exported from `@inixiative/permissions` — recursive authorization rule combining ABAC predicates, relation walks, list arms, action delegation, boolean groups, and terminal allow/deny.
- **ActionRuleKind**: `'delegate' | 'rel' | 'list' | 'rule' | 'any' | 'all' | 'allow' | 'deny'` — the 8 arms offered by the editor.
- **ActionRuleNode**: `ActionLeafNode | ActionGroupNode` descriptor tree returned by `buildActionRoot`, carrying `kind`, `issues` from `validateActionRule`, and arm-specific controls (`delegate`, `rel`, `list`, `rule`, `children`).
- **ActionPath**: `number[]` addressing nodes through `any` / `all` group indices and index `0` for a `list` arm's `condition`.
- **Rule lens (`lensesAtRow(...).rule`)**: Permissions' own lens for authoring a `{ rule }` ABAC leaf, including supplied maps (e.g. `actor:User.id`) on the current row only, judged under `{ positive: true, rowKey: engineGlobals.get('permissions.idField') }`.
- **List arm (`kind: 'list'`)**: Checks `arrayOperator: 'any'` over a declared list (`declaredListsOf`), building its nested `ActionRule` `condition` at the item resource via `lensesAtListItem` (one list per walk — no nested list arm under an item).
- **Rel walk (`kind: 'rel'`)**: Multi-hop to-one/bridge walk whose segments come from `relationHopsFrom(schemaMap, at, walked)`, terminating in an `action` on the target resource.
- **TransitionMap**: `Record<string, Record<string, Action>>` (`resource → action → { paths: Transition[], label? }`) matching `@inixiative/transitions` (serializable types re-declared here).
- **Side / ToSide**: `from` and `to` halves of a `Transition` edge: each carries a json-rules `predicate` and an optional `permission: ActionRule`; `ToSide` adds optional `merge?: MergeStrategy`.
- **MergeStrategy**: Serializable `to.merge` strategy: `'spread' | 'deepMerge' | { kind: 'append', path: string } | { kind: 'appendUnique', path: string }`.

## 1. What this Warden covers

This Warden covers the entire `@inixiative/rules-builder/permissions` entry point (`src/permissions/` and `src/transitions/`): editing a `SchemaMap` with `usePermissionBuilder`, editing a single `ActionRule` with `useActionRuleBuilder` or `buildActionRoot`, pure `ActionPath` and schema helpers, and editing a `TransitionMap` with `useTransitionBuilder`.

**When NOT to speak:**
- Do NOT speak for `RuleBuilderSource`, `builderSource`, `resolve`, `describeScopeFields`, `lensScopeSurface`, or `SavedRule` — those belong to `lens-sources-and-surfaces`.
- Do NOT speak for standalone condition editing (`useRuleBuilder`, `useFilteredCollection`, `buildRoot` internals, `RulePath` tree mutators) — those belong to `rule-builder-and-condition-tree`.
- Do NOT speak for `Decoration`, facets, presets, `Variable` slots, or `selectors` — those belong to `decoration-facets-and-presets`.
- Do NOT speak for `buildValueExpressionRoot`, `buildCategorizationRoot`, or `buildEntitlementGrantRoot` (entitlement grants live on the main entry, not `./permissions`) — those belong to `value-categorization-and-entitlement-editors`.

## 2. The domain

Every permission rule is authored directly inside the lenses `@inixiative/permissions` judges it in, so the builder never offers paths or hops that `validateSchemaMap` / `makeRebacCheck` will refuse:
- `lensesAtRow(schemaMap, resource)` supplies the `{ rule }` lens (with supplied maps like `actor:User` readable on the current row only).
- `relationHopsFrom(schemaMap, at, walked)` supplies valid to-one relations and bridge hops for `{ rel }` walks (never looping back to an already-visited model, allowing one-hop self relations as permissions allows).
- `declaredListsOf(schemaMap, resource)` and `lensesAtListItem(schemaMap, resource, rel)` drive `list` arms and their item-scoped `condition` sub-trees (only declared `down` paths are visible on the item; no second list under an item).
- `validateActionRule(rule, { schemaMap, resource, action })` computes every node's `issues` in one pass (shape errors, self-delegation, reads outside lens, non-positive rules, invalid hops).

### Sibling comparisons: permission & transition editors

| Member | Use when | Not when |
| --- | --- | --- |
| `usePermissionBuilder({ value, onChange, maxDepth? })` | Editing the full `permissions` map across resources and actions inside a `SchemaMap` (controlled: hands back updated `SchemaMap`). | Editing a single standalone `ActionRule` without managing the whole schema map. |
| `useActionRuleBuilder({ schemaMap, resource, action?, defaultValue?, onChange?, maxDepth? })` | Editing one `ActionRule` on a resource in an uncontrolled React component. | Managing multiple resources/actions (use `usePermissionBuilder`) or composing inside another pure builder (use `buildActionRoot`). |
| `buildActionRoot(rule, opts)` | Pure headless builder for one `ActionRule` (used by `usePermissionBuilder`, `useActionRuleBuilder`, and `useTransitionBuilder.permissionRoot`). | You want React state ownership — use `useActionRuleBuilder`. |
| `useTransitionBuilder({ value, onChange, schemaMap, predicateLens?, maxDepth? })` | Editing a `TransitionMap` of `from → to` state edges with json-rules predicates, optional per-side `ActionRule` permissions, and serializable `to.merge` strategies. | Editing pure ReBAC/ABAC permissions with no state transitions (use `usePermissionBuilder`), or authoring non-serializable callback merges. |
| **Nothing needed** | Only immutably setting/removing an action in a `SchemaMap` or mutating an `ActionRule` tree without UI descriptors — call `setSchemaAction` / `removeSchemaAction` or `actionTree` helpers directly. | Rendering interactive pickers with permissions lens validation. |

### Errors thrown

Pure `ActionRule` tree helpers in `src/permissions/actionTree.ts` throw `Error` on misuse:
- `setActionNode` (via internal `withChildren`): `'withChildren: not a group or a list arm'` if descending into a non-container node.
- `addActionChild`: `'addActionChild: target is not a group'`.
- `removeActionNode`: `'removeActionNode: cannot remove the root'`, `'removeActionNode: parent is not a group'` (a list arm's `condition` cannot be removed via `removeActionNode`).

## 3. Everything that exists here, by class

### Class permission-schema-builder

- **usePermissionBuilder** `src/permissions/usePermissionBuilder.ts#usePermissionBuilder` [primitive] Controlled React hook editing `schemaMap.permissions` across `map:Model` resources | Say: "permission schema builder hook", "edit SchemaMap permissions" | Use: `const pb = usePermissionBuilder({ value: schemaMap, onChange: setSchemaMap })` | Reach: `import { usePermissionBuilder } from '@inixiative/rules-builder/permissions'`
- **UsePermissionBuilderOptions** `src/permissions/usePermissionBuilder.ts#UsePermissionBuilderOptions` [type] Options `{ value: SchemaMap, onChange: (schemaMap: SchemaMap) => void, maxDepth?: number }` | Say: "usePermissionBuilder options", "permission builder props" | Use: `const opts: UsePermissionBuilderOptions = { value: schemaMap, onChange }` | Reach: `import type { UsePermissionBuilderOptions } from '@inixiative/rules-builder/permissions'`
- **UsePermissionBuilder** `src/permissions/usePermissionBuilder.ts#UsePermissionBuilder` [type] Return shape (`value`, `setSchema`, `resources`, `actionsByResource`, `actionsOf`, `addResource`, `removeResource`, `addAction`, `removeAction`, `setAction`, `actionRoot`) | Say: "permission builder handle", "usePermissionBuilder return type" | Use: `const root = pb.actionRoot('db:User', 'read')` | Reach: `import type { UsePermissionBuilder } from '@inixiative/rules-builder/permissions'`
- **actionNamesByResource** `src/permissions/schema.ts#actionNamesByResource` [helper] Map each resource (`map:Model`) in a `SchemaMap` to its array of action names | Say: "list action names per resource", "resource actions map" | Use: `const names = actionNamesByResource(schemaMap)` | Reach: `import { actionNamesByResource } from '@inixiative/rules-builder/permissions'`
- **setSchemaAction** `src/permissions/schema.ts#setSchemaAction` [helper] Immutably set `schemaMap.permissions[resource].actions[action] = rule` (creating the resource entry if absent) | Say: "set permission rule in SchemaMap", "update schema action" | Use: `const next = setSchemaAction(schemaMap, 'db:User', 'read', true)` | Reach: `import { setSchemaAction } from '@inixiative/rules-builder/permissions'`
