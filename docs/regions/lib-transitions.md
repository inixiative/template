<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Transitions (@inixiative/transitions): Warden knowledge (template)

**Routing:** Is this about @inixiative/transitions (v0.10.0) or template transition definitions: Action / Transition / TransitionEndpoint (from / to predicate + permission), defineTransitions, validateTransition / runTransition / availableTransitions / affordances, tenant-stored transitions & merge, or template transitions in packages/permissions/src/transitions/ (memberRoleTransitions, integrationResourceTransitions, creating / updating / fieldIs)? Jobs: gating status or role changes through a transition state machine, checking which actions are available on a record, or authorizing from-state and to-state permissions.

## Glossary

**@inixiative/transitions**
Installed state-machine & authorization library (`^0.10.0` in `@template/permissions` and `api`) integrating `@inixiative/json-rules` predicates and `@inixiative/permissions` `ActionRule`s over `from` -> `to` transitions.

**Transition / Action**
An `Action` holds `paths: Transition[]`; each `Transition` declares `from: { predicate?, permission? }` and `to: { predicate?, permission? }`.

**memberRoleTransitions**
Template transition (`packages/permissions/src/transitions/memberRoleTransitions.ts`) gating `changeRole` on `OrganizationUser` / `SpaceUser` with `memberRoleWrite(tenant)` on both `from` and `to`.

**integrationResourceTransitions**
Template transition (`packages/permissions/src/transitions/integrationResourceTransitions.ts`) gating `changeStatus` and `register` across `IntegrationResourceStatus` (`tracked`, `missing`, `untracked`), separating person-only vs integration-actor transitions.

**creating / updating / fieldIs**
Shared predicate helpers in `packages/permissions/src/transitions/utils.ts` for writing transition `from`/`to` rules alongside `notDeleted`.

## 1. What this Warden covers

`@inixiative/transitions@0.10.0` lifecycle guards, transition authorization, affordances, tenant-stored transitions, and template's concrete transitions (`memberRoleTransitions`, `integrationResourceTransitions`).

### When NOT to speak
- Static ReBAC `schemaMap` rules unrelated to state transitions -> `permissions-rebac` / `lib-permissions`.
- Inquiry status lifecycle (handled by Inquiry services) -> `inquiry-handlers`.

## 2. The domain

In `template` (FEAT-027 / #327), status and role changes are declared as `@inixiative/transitions` actions rather than scattered `if (oldStatus !== ...)` checks in controllers. Each path verifies both the `from` state + permission and the `to` state + permission atomically.

| Member | Use when | Not when |
|---|---|---|
| **`@inixiative/transitions` Action** | Changing a field whose allowed next values or required permissions depend on both the old and new state (e.g. `role`, `IntegrationResource.status`) | Simple stateless field edits (use `schemaMap` `manage` + `RulesRegistry`) |
| **`RulesRegistry`** | Row invariants that must hold on every write regardless of who acts or what the previous state was | Actor- or previous-state-dependent transitions |

## 3. Everything that exists here, by class

### Class `lib-transitions`
- **memberRoleTransitions** `packages/permissions/src/transitions/memberRoleTransitions.ts` [schema] `changeRole` transition for org/space members | Say: "member role change transition" | Use: `memberRoleTransitions('organization')` | Reach: `import { memberRoleTransitions } from '@template/permissions/transitions'`
- **integrationResourceTransitions** `packages/permissions/src/transitions/integrationResourceTransitions.ts` [schema] `changeStatus` and `register` transitions for `IntegrationResource` | Say: "integration resource tracked/missing/untracked transition" | Use: `integrationResourceTransitions.changeStatus` | Reach: `import { integrationResourceTransitions } from '@template/permissions/transitions'`
- **creating / updating / fieldIs** `packages/permissions/src/transitions/utils.ts` [helper] Predicate helpers for transition endpoints | Say: "transition predicate for create vs update" | Use: `fieldIs('status', 'tracked')` | Reach: `packages/permissions/src/transitions/utils.ts`

## 4. The specifics, in full

### Lifecycle guards and affordances

**Routing:** Is this about whether a record may change state, which actions are open to a record, or querying every record ready for an action? Signals: checkTransition, checkPath, available, eligible, describe, TransitionMap, Action, Transition, Side, ToSide, Include, Row, CheckResult, Reason, PathReason, SideReason, PredicateOptions, TransitionOptions, EligibleOptions, executePrismaPlan, toPrisma, map-qualified resource keys ('db:Inquiry'), from/to predicate asymmetry, HTTP 403 vs 409, now / timeZone / weekStart / bindings, column-to-column comparisons, requires metadata, registerEngineGlobals. Jobs: guard an update, turn an imperative lifecycle precondition into a declarative rule, list enabled action buttons for a record, query all eligible rows in Prisma, format a transition failure message, decide whether transitions fits vs a state machine or hooks.

## Glossary

- **TransitionMap:** Top-level registry object `Record<string, Record<string, Action>>` mapping a map-qualified resource key (e.g. `'db:Inquiry'`) to its named transition actions.
- **Resource:** Map-qualified entity key (`map:Model`, e.g. `'db:Inquiry'`) shared with `@inixiative/permissions` `SchemaMap` so a transition's `permission` delegates cleanly.
- **Action:** A named lifecycle verb (`{ paths: Transition[], label?: string }`) representing the logical OR of its candidate edges plus optional UI affordance metadata.
- **Transition (Path):** One atomic `{ from: Side, to: ToSide }` edge; disjunction always lives on `Action.paths`, never inside a `Transition`.
- **Side:** One half of an edge (`{ predicate: Condition, permission?: ActionRule, requires?: Include }`) evaluated against one concrete record.
- **ToSide:** Target half of an edge (`Side & { merge?: Merge }`) evaluated against the resulting (merged) record produced by `applyMerge`.
- **Predicate:** A `@inixiative/json-rules` `Condition` judging whether a state shape is legal (separate from authorization).
- **Requires:** Prisma-include-shaped `Include` (`Record<string, unknown>`) metadata naming relations a side's predicate reads; ignored by the kernel today (loader is future work).
- **CheckResult:** Return type `true | Reason` of `checkTransition` — never a bare `false`.
- **Reason:** Top-level failure object `{ paths: PathReason[] }` carrying one `PathReason` per candidate path tried.
- **PathReason:** Single-edge failure object `{ from?: SideReason, to?: SideReason }` returned by `checkPath`.
- **SideReason:** Per-side failure object `{ predicate?: string, permission?: string }` keeping legality and authz failures independent.
- **Affordance:** The list of action names currently offerable on a single record (`available()`), evaluated strictly on the `from` side.
- **Eligible plan:** The `ToPrismaResult` (`{ steps: [...] }`) returned by `eligible()`, executed through json-rules' `executePrismaPlan(plan, prisma)` to produce a Prisma `where`.
- **PredicateOptions:** Alias of json-rules' `CheckOptions` (`now`, `timeZone`, `weekStart`, `bindings`) passed uniformly to `checkPath`, `checkTransition`, `available`, and `eligible`.
- **Engine globals:** json-rules' shared `engineGlobals` registry where `src/engineGlobals.ts` registers the `'transitions'` namespace (`{}`) on package import.

## 1. What this Warden covers

This Warden owns the core lifecycle data model (`TransitionMap`, `Action`, `Transition`, `Side`, `ToSide`, `Include`, `Row`), the single-edge kernel (`checkPath`), the registry evaluation and query functions (`checkTransition`, `available`, `eligible`), failure reporting (`CheckResult`, `Reason`, `PathReason`, `SideReason`, `describe`), predicate evaluation/compilation options (`PredicateOptions`, `TransitionOptions`, `EligibleOptions`), `src/engineGlobals.ts`, and the package's scope/non-goals.

**When NOT to speak:**
- Do NOT speak on how `Authorize` is implemented, `makeAuthorize`, `PermissionsAuthorizeOptions`, `SchemaMap`, `bridgeDataOf`, `Actor`, `ActionRule` syntax, superadmin bypass, or cycle handling — hand off to `transition-authorization`.
- Do NOT speak on `from.permission` vs `to.permission` authz rule design or choosing which side holds an ABAC permission — hand off to `transition-authorization`.
- Do NOT speak on `applyMerge`, `MergeStrategy` (`'spread'`, `'deepMerge'`, `append`, `appendUnique`), merge callbacks, `isSerializable` / `isSerializableMerge`, or `validateTransition` / `ValidateOptions` / validation error codes — hand off to `tenant-stored-transitions`.

## 2. The domain

`@inixiative/transitions` is a **stateless guard + affordance layer**, not a state machine:
- It owns no state, does not persist records, does not execute side effects or hooks, and never imports Prisma.
- A single declarative rule set drives both **point checks** (`checkTransition` / `checkPath` / `available`) and **set queries** (`eligible`), guaranteeing that `eligible` never returns records `checkTransition` would refuse (if Prisma cannot express a predicate, `eligible` throws).
- **Load-bearing `from`/`to` asymmetry:** `from.predicate` and `from.permission` evaluate against the **current** `record`; `to.predicate` and `to.permission` evaluate against the **merged** `next` record (`applyMerge(transition.to.merge, record, changes)`).
- **No short-circuiting inside a path; first-match across paths:** Inside `checkPath`, all four independent slots (`from.predicate`, `from.permission`, `to.predicate`, `to.permission`) are always evaluated so the caller sees every failure on that edge. Across an action's `paths`, `checkTransition` returns `true` on the **first** passing path and otherwise returns `{ paths }` containing one `PathReason` per path tried.

### Guard & query operations — sibling comparison

| Member | Use when | Not when |
|---|---|---|
| `checkTransition` | Guarding a named action from a `TransitionMap` (multi-path OR, authoritative check before applying a mutation) | Checking a standalone `Transition` without a registry (`checkPath`), listing UI buttons without proposed changes (`available`), or querying a DB set (`eligible`) |
| `checkPath` | Evaluating one atomic `Transition` edge directly (unit tests, custom dispatch, low-level kernel use) | Evaluating a multi-path `Action` by resource/action name (`checkTransition`) |
| `available` | Rendering UI action affordances ("which verbs can be offered on this record right now?") | Authoritatively authorizing a mutation with proposed `changes` — `available` NEVER checks `to.predicate` or `to.permission` |
| `eligible` | Building a bulk Prisma query plan ("every row ready for `action`") via `executePrismaPlan` | Checking permissions (only `from.predicate` compiles), or when a predicate uses row-read date offsets (`$.field` in `ago`) which Prisma cannot compute |
| `describe` | Turning a failed `Reason` into a single human-readable string for logs, errors, or UI toasts | Deciding HTTP 403 vs 409 programmatically — inspect `Reason.paths[*].from/to` structured fields instead |
| *Nothing from transitions* | Running cross-entity side effects, multi-step sagas, workflow orchestration, or storing state machines | Declaratively gating a state change or listing eligible actions/rows |

### Failure interpretation — HTTP mapping pattern

| Failure pattern in `Reason` | Meaning | Recommended HTTP status |
|---|---|---|
| At least one path failed ONLY on `permission` (no `predicate` failure on that path) | State transition is legal, but actor lacks permission | `403 Forbidden` |
| Every path has a `predicate` failure (`from.predicate` or `to.predicate`) | Current state or proposed target state is illegal | `409 Conflict` |
| `reason.paths` is empty (`[]`) | Action is registered with zero paths | `409 Conflict` (`describe` returns `'no transition path available'`) |

### Errors thrown (programmer / compilation errors)

- **Unknown resource or action** (`checkTransition`, `eligible`): throws `Error('transition: no action "<action>" registered on resource "<resource>"')`. Note: `available` does NOT throw on an unknown resource — it returns `[]`.
- **Unresolved binding** (`checkPath`, `checkTransition`, `available`, `eligible`): json-rules throws naming the missing binding key (including an unsupplied `{ bind }` in `timeZone`) rather than silently matching.
- **Uncompilable Prisma rule** (`eligible`): json-rules `toPrisma` throws (e.g. row-read offset/magnitude `{ ago: { seconds: { path: '$.windowSeconds' } } }`, or a column-to-column comparison `{ path: 'required' }` when no schema `map`/`lens` is provided).
- **Malformed json-rules rule** (`checkPath`, `checkTransition`, `available`, `eligible`): json-rules 3/4+ throws on rules it refuses (e.g. `in` with a scalar, unknown period unit or aggregate mode); validate tenant rules on save via `validateTransition` (see `tenant-stored-transitions`).

## 3. Everything that exists here, by class

### Class transition-model

- **TransitionMap** `src/types.ts#TransitionMap` [type] Registry dictionary `Record<string, Record<string, Action>>` keyed by map-qualified resource (e.g. `'db:Inquiry'`) then action name | Say: "registry of transitions", "map of resources to lifecycle actions" | Use: `const rules: TransitionMap = { 'db:Inquiry': { approve: { paths: [...] } } }` | Reach: `import type { TransitionMap } from '@inixiative/transitions'`
- **Action** `src/types.ts#Action` [type] Named verb `{ paths: Transition<R>[]; label?: string }` representing the OR of candidate edges plus optional UI label | Say: "lifecycle action object", "multi-path transition verb" | Use: `const approve: Action = { label: 'Approve', paths: [edge] }` | Reach: `import type { Action } from '@inixiative/transitions'`
- **Transition** `src/types.ts#Transition` [type] Atomic `{ from: Side; to: ToSide<R> }` edge evaluated against current vs merged record | Say: "single transition edge", "from-to guard pair" | Use: `const edge: Transition = { from: { predicate: ... }, to: { predicate: ... } }` | Reach: `import type { Transition } from '@inixiative/transitions'`
- **Side** `src/types.ts#Side` [type] Half of a transition: `{ predicate: Condition; permission?: ActionRule; requires?: Include }` | Say: "from side shape", "predicate plus permission and requires" | Use: `const from: Side = { predicate: { field: 'status', operator: 'equals', value: 'pending' }, permission: 'resolve' }` | Reach: `import type { Side } from '@inixiative/transitions'`
- **ToSide** `src/types.ts#ToSide` [type] Target half of a transition: `Side & { merge?: Merge<R> }` | Say: "to side shape with merge", "target state side" | Use: `const to: ToSide = { predicate: { field: 'status', operator: 'equals', value: 'approved' }, merge: 'spread' }` | Reach: `import type { ToSide } from '@inixiative/transitions'`
- **Include** `src/types.ts#Include` [type] Prisma-include-shaped metadata `Record<string, unknown>` listing relations a side's predicate reads (ignored by the kernel today) | Say: "requires relation metadata", "prisma include shape on a side" | Use: `const requires: Include = { organization: { organizationUsers: true } }` | Reach: `import type { Include } from '@inixiative/transitions'`
- **Row** `src/types.ts#Row` [type] Re-exported `Row` type from `@inixiative/json-rules` representing an untyped record object passed to checks and merges | Say: "generic record row type", "json-rules Row" | Use: `const record: Row = { status: 'pending' }` | Reach: `import type { Row } from '@inixiative/transitions'`

### Class check-transition

- **checkTransition** `src/registry.ts#checkTransition` [primitive] Authoritative registry check: tries an action's paths in order via `checkPath`, returning `true` on the first passing edge or `Reason { paths }` if none pass | Say: "guard a state update", "check if this transition action is allowed" | Use: `checkTransition(rules, 'db:Inquiry', 'approve', record, changes, { actor, authorize, now })` | Reach: `import { checkTransition } from '@inixiative/transitions'`
- **checkPath** `src/check.ts#checkPath` [primitive] Single-edge kernel: merges `(record, changes)` with `transition.to.merge` and independently evaluates `from.predicate`, `from.permission`, `to.predicate`, `to.permission` without short-circuiting | Say: "evaluate one transition edge", "check a single from-to path" | Use: `checkPath(edge, record, changes, { actor, authorize, now, bindings })` | Reach: `import { checkPath } from '@inixiative/transitions'`
- **describe** `src/describe.ts#describe` [helper] Formats a structured `Reason` into a human-readable string for logs, UI messages, or error responses | Say: "format transition failure reason", "human-readable rejection message" | Use: `const message = describe(result)` | Reach: `import { describe } from '@inixiative/transitions'`
- **CheckResult** `src/types.ts#CheckResult` [type] Union `true | Reason` returned by `checkTransition` | Say: "transition check return type", "true or structured reason" | Use: `const res: CheckResult = checkTransition(rules, 'db:Inquiry', 'approve', rec, ch)` | Reach: `import type { CheckResult } from '@inixiative/transitions'`
- **Reason** `src/types.ts#Reason` [type] Multi-path failure object `{ paths: PathReason[] }` with one entry per candidate path tried | Say: "structured transition denial", "list of path failure reasons" | Use: `if (res !== true) { const failed: Reason = res; }` | Reach: `import type { Reason } from '@inixiative/transitions'`
- **PathReason** `src/types.ts#PathReason` [type] Single-edge failure object `{ from?: SideReason; to?: SideReason }` returned by `checkPath` | Say: "per-path failure detail", "from and to failure split" | Use: `const r: true | PathReason = checkPath(edge, rec, ch)` | Reach: `import type { PathReason } from '@inixiative/transitions'`


---

### Transition authorization

**Routing:** Is this about who may perform a transition, wiring @inixiative/permissions into transitions, or placing permission rules on from vs to? Signals: makeAuthorize, PermissionsAuthorizeOptions, Authorize, Actor, ActionRule, AuthorizeOptions, schemaMap, SchemaMap, bridgeDataOf, Subject.bridgeData, isSuperadmin, makeRebacCheck, from.permission, to.permission, actor:Acting, actor:User, actor:Token, string delegation, { rel, action }, abac { rule }, any/all, true/false/null terminals, permissionRules per-row override, permission cycles. Jobs: connect permissions SchemaMap to checkTransition or available, pass who is acting via bridgeDataOf, decide between from.permission and to.permission, run legality-only checks without authz, handle superadmin bypass or cyclic delegation rules.

## Glossary

- **Authorize:** Resource-free callback `(rule: ActionRule, record: Row, actor: Actor) => boolean` injected into `checkPath`, `checkTransition`, and `available`.
- **ActionRule:** Serializable permission algebra re-exported directly from `@inixiative/permissions` (`string` delegation, `{ rel, action }`, abac `{ rule }`, `{ any }`, `{ all }`, boolean terminals `true`/`false`, and `null`).
- **Actor:** Opaque `unknown` value representing who is acting as the host app models it; the kernel never inspects it and hands it untouched to `authorize`.
- **AuthorizeOptions:** Check option slice `{ actor?: Actor; authorize?: Authorize }`; omitting `authorize` puts checks into legality-only mode.
- **makeAuthorize:** Curried production adapter `makeAuthorize<R, A>(options)(resource) => Authorize` bridging `@inixiative/permissions`' `makeRebacCheck` onto the `Authorize` seam.
- **PermissionsAuthorizeOptions:** Configuration object `{ schemaMap, isSuperadmin?, bridgeDataOf? }` passed to `makeAuthorize`.
- **SchemaMap:** `@inixiative/permissions`' single schema object `{ fieldMaps, polymorphismRegistries?, bridges?, permissions }` holding field maps, supplied/joined bridges, and all rebac permission rules keyed by `map:Model`.
- **bridgeDataOf:** Callback `(record: Row, actor: A) => Subject<R>['bridgeData']` supplying the `map:Model → Row[]` tables each permissions check reads (including who is acting via supplied bridges like `actor:Acting` / `actor:User`, plus far rows of joined bridges).
- **Supplied bridge:** A no-join bridge in `SchemaMap.bridges` (e.g. `{ endpoints: [{ fieldMap: 'db' }, { fieldMap: 'actor', model: 'User' }], cardinality: 'oneToOne' }`) allowing ABAC `{ rule }` conditions to read `actor:User.id` from `bridgeData`.
- **Side permission:** Per-side `from.permission` (evaluated against the current record) or `to.permission` (evaluated against the merged record); effective authz is `from.permission AND to.permission`.
- **Terminal deny:** `null` or `false` as an `ActionRule` — explicitly denies even when `authorize` is injected (contrast with `undefined` / absent, which is open).
- **Legality-only mode:** Calling `checkPath`, `checkTransition`, or `available` without `authorize`, skipping all permission checks while still evaluating predicates.
- **Per-row `permissionRules`:** Additive (OR) row-level override supported by `@inixiative/permissions` when `record.permissionRules` carries an entry for the delegated action.
- **Permission cycle:** Circular string delegation (e.g. `read: 'read'` or `x: 'y', y: 'x'`) caught by `makeAuthorize` (matching `/Cycle detected/`) and turned into `false` (fail-closed).

## 1. What this Warden covers

This Warden owns the authorization seam between `@inixiative/transitions` and `@inixiative/permissions`: the injected `Authorize` callback contract (`Authorize`, `Actor`, `ActionRule`, `AuthorizeOptions`), per-side permission placement semantics (`from.permission` vs `to.permission`), and the `makeAuthorize` adapter (`PermissionsAuthorizeOptions`, `SchemaMap`, `bridgeDataOf`, `isSuperadmin`, cycle fail-closed handling).

**When NOT to speak:**
- Do NOT speak on predicate legality evaluation (`checkPath` predicate flow, `checkTransition` multi-path resolution, `available`, `eligible` Prisma compilation, `describe`, or `Reason` HTTP mapping) — hand off to `lifecycle-guards`.
- Do NOT speak on validating an `ActionRule` on save via `validateTransition(t, { permission: { schemaMap, resource } })` or `invalid_permission` issue codes — hand off to `tenant-stored-transitions`.
- Do NOT speak on `to.merge`, `applyMerge`, or serializability — hand off to `tenant-stored-transitions`.

## 2. The domain

The transition kernel **never evaluates authorization rules itself**. Instead, authorization is split cleanly across two boundaries:

1. **Per-side placement (why there is NO action-level or edge-level `permission`):**
   - Every authz check reads a concrete record, and ABAC `{ rule }` conditions depend on field values that the transition itself may change.
   - `from.permission` runs against the **current (pre-change)** record — essential for "who may leave this state" rules (e.g. "only an admin may demote a row whose current `role` is `'owner'`", which the merged record overwrites).
   - `to.permission` runs against the **resulting (merged)** record — essential for "who may enter this target state" rules (e.g. "only an owner may grant `role: 'owner'`").
   - Effective edge authorization is `from.permission AND to.permission`.
   - Absence (`undefined`) means **open**; `null` or `false` means **terminal deny** (unless superadmin bypass applies).
   - Note: `available()` only checks `from.permission` because the merged record does not exist without proposed changes; `to.permission` defers to `checkTransition()`.

2. **The `makeAuthorize` bridge to `@inixiative/permissions` (0.29/0.30+):**
   - `@inixiative/permissions` holds NO built-in actor. `Actor` in transitions is `unknown` (whatever value the app holds).
   - A `{ rule }` reads who is acting strictly from the rows `bridgeDataOf(record, actor)` supplies under the schema map's supplied bridges (such as `'actor:Acting'`, `'actor:User'`, `'actor:Token'`). Without `bridgeDataOf`, any rule referencing actor rows is denied.
   - Acting as yourself is modeled as a `{ rel, action }` walk to your own related entry (e.g. `{ rel: 'user', action: 'operate' }` where `db:user.operate` compares `id` to `actor:User.id`); a row without that relation loaded is denied.
   - `makeAuthorize(options)` compiles `makeRebacCheck(options.schemaMap)` once and returns a resource-binding factory `(resource: R) => Authorize`.

### Permission placement — sibling comparison

| Placement | Use when | Not when |
|---|---|---|
| `from.permission` | Capability depends on the **current** record, its existing relations, or a changing field's OLD value ("only requester may cancel", "only admin may remove an existing owner"); also filters `available()` | Checking a field value that only exists after merging `changes` |
| `to.permission` | Capability depends on the **resulting (merged)** record or target field values ("only org owner may promote a member to owner") | Expecting `available()` to hide the action — `available()` never evaluates `to.permission` |
| Both `from.permission` and `to.permission` | Transition requires passing checks on both pre-change and post-change state (ANDed; both sides reported independently if both fail) | One check alone covers the invariant (avoid redundant identical checks) |
| Omit `permission` (`undefined`) | Side is intentionally open to any actor (or governed purely by predicate legality) | Wanting a hard deny — use `null` or `false`, never omit |
| Omit `authorize` in options | Evaluating state legality only (e.g. system jobs, tests, dry-run legality checks) | Production user-initiated endpoints that must enforce authz |

### Authorizer choice — sibling comparison

| Authorizer | Use when | Not when |
|---|---|---|
| `makeAuthorize({ schemaMap, isSuperadmin?, bridgeDataOf? })(resource)` | Production apps using `@inixiative/permissions` 0.29/0.30+ with a `SchemaMap` | Unit tests that don't want to construct a full `SchemaMap` |
| Custom `Authorize` callback `(rule, record, actor) => boolean` | Lightweight unit tests or non-`@inixiative/permissions` authz backends | Re-implementing rebac delegation, relation walks, or cycle detection in production (always use `makeAuthorize`) |
| No `authorize` (`undefined`) | Legality-only evaluation | Any call that must enforce `from.permission` / `to.permission` |

### Errors and fail-closed behavior

- **Cyclic delegation graph:** `makeRebacCheck` throws an error matching `/Cycle detected/` on self-delegation (`read: 'read'`) or mutual cycles (`x: 'y', y: 'x'`). `makeAuthorize` catches `CYCLE.test(error.message)` and returns `false` (fail-closed) so guards always terminate.
- **Other permissions errors:** Any non-cycle error thrown by `makeRebacCheck` (for example, an invalid `{ rule }` refused by permissions' gate) is **rethrown** by `makeAuthorize` — never swallowed into `false`.
- **Unloaded relations:** A `{ rel, action }` walk on a row whose relation property is missing or `null` returns `false` (denied).
- **Missing `bridgeDataOf`:** Any rule referencing supplied actor rows (e.g. `actor:User.id`) evaluates to `false` (denied).

## 3. Everything that exists here, by class

### Class authorize-seam

- **makeAuthorize** `src/authorize.ts#makeAuthorize` [primitive] Curried factory `makeAuthorize<R, A>(options)(resource) => Authorize` bridging `@inixiative/permissions`' `makeRebacCheck(schemaMap)` onto transitions' injected `Authorize` seam | Say: "wire permissions into checkTransition", "build a transition authorizer from SchemaMap" | Use: `const authorize = makeAuthorize<string, Acting>({ schemaMap, isSuperadmin, bridgeDataOf })('db:Inquiry')` | Reach: `import { makeAuthorize } from '@inixiative/transitions'`
- **PermissionsAuthorizeOptions** `src/authorize.ts#PermissionsAuthorizeOptions` [type] Options for `makeAuthorize<R, A>`: `{ schemaMap: SchemaMap<R>; isSuperadmin?: (actor: A) => boolean; bridgeDataOf?: (record: Row, actor: A) => Subject<R>['bridgeData'] }` | Say: "makeAuthorize options type", "schemaMap and bridgeDataOf config" | Use: `const opts: PermissionsAuthorizeOptions<string, Acting> = { schemaMap, bridgeDataOf }` | Reach: `import type { PermissionsAuthorizeOptions } from '@inixiative/transitions'`
- **Authorize** `src/types.ts#Authorize` [type] Resource-free injected callback `(rule: ActionRule, record: Row, actor: Actor) => boolean` evaluated per side by `checkPath` and `available` | Say: "injected permission callback type", "custom transition authorizer" | Use: `const authorize: Authorize = (rule, record, actor) => true` | Reach: `import type { Authorize } from '@inixiative/transitions'`
- **Actor** `src/types.ts#Actor` [type] Opaque `unknown` type for whoever is acting; the kernel passes it untouched to `authorize` | Say: "transition actor type", "opaque caller identity" | Use: `const actor: Actor = { model: 'User', record: user }` | Reach: `import type { Actor } from '@inixiative/transitions'`
- **AuthorizeOptions** `src/types.ts#AuthorizeOptions` [type] Option slice `{ actor?: Actor; authorize?: Authorize }` threaded into `checkPath`, `checkTransition`, and `available` | Say: "authz options for transition checks", "actor and authorize fields" | Use: `const authOpts: AuthorizeOptions = { actor, authorize }` | Reach: `import type { AuthorizeOptions } from '@inixiative/transitions'`

### Class permission-placement

- **ActionRule** `src/types.ts#ActionRule` [type] Re-exported serializable permission rule algebra from `@inixiative/permissions` (`string`, `{ rel, action }`, `{ rule }`, `{ any }`, `{ all }`, `true`, `false`, `null`) used on `Side.permission` | Say: "per-side permission rule type", "rebac action rule on from or to" | Use: `const permission: ActionRule = { any: ['resolve', { rel: 'user', action: 'operate' }] }` | Reach: `import type { ActionRule } from '@inixiative/transitions'`

## 4. The specifics, in full

### Exact `makeAuthorize` implementation contract (`src/authorize.ts`)

```ts
export type PermissionsAuthorizeOptions<R extends string = string, A = Actor> = {
  schemaMap: SchemaMap<R>;
  isSuperadmin?: (actor: A) => boolean;
  bridgeDataOf?: (record: Row, actor: A) => Subject<R>['bridgeData'];
};

export const makeAuthorize = <R extends string = string, A = Actor>(
  options: PermissionsAuthorizeOptions<R, A>,
): ((resource: R) => Authorize)
```

- Compiles `const check = makeRebacCheck<R>(options.schemaMap)` once when `makeAuthorize(options)` is called.
- Binds `resource: R` (map-qualified, e.g. `'db:Inquiry'`) when the returned function is invoked.
- On each `authorize(rule, record, actor)` call:
  1. Casts `const acting = actor as A` (the kernel accepts `Actor = unknown`; the caller is responsible for passing a value matching `A`).
  2. Constructs `permix: PermixLike = { check: () => false, isSuperadmin: () => options.isSuperadmin?.(acting) ?? false }`. Note that `permix.check` always returns `false` — permissions are resolved via `schemaMap.permissions`, `bridgeData`, and `isSuperadmin`.
  3. Constructs `subject: Subject<R> = { resource, record, bridgeData: options.bridgeDataOf?.(record, acting) }`.
  4. Calls `check(permix, subject, rule as ActionRule)`.
  5. Catches `error instanceof Error && /Cycle detected/.test(error.message)` and returns `false`; rethrows all other errors.

### Wiring actor rows via `SchemaMap` + `bridgeDataOf` (canonical pattern from `README.md` & `test/authorize.test.ts`)

```ts
import type { SchemaMap } from '@inixiative/permissions';
import { checkTransition, makeAuthorize } from '@inixiative/transitions';

type Acting = { model: 'User' | 'Token'; record: { id: string } };

const authorizeFor = makeAuthorize<string, Acting>({
  schemaMap, // { fieldMaps: { db, actor }, bridges: actorBridges, permissions }
  isSuperadmin: (actor) => actor.model === 'User' && actor.record.id === 'root',
  bridgeDataOf: (_record, actor) => ({


---

### Tenant-stored transitions and merge

**Routing:** Is this about how proposed changes merge into the resulting record, checking whether a transition can be persisted as JSON, or validating tenant-authored transitions on save? Signals: applyMerge, to.merge, Merge, MergeStrategy, 'spread', 'deepMerge', { kind: 'append', path }, { kind: 'appendUnique', path }, callback merge, isSerializable, isSerializableMerge, validateTransition, ValidateOptions, predicateLens, permission: { schemaMap, resource }, requireSerializable, ValidationResult, ValidationIssue, missing_side, missing_predicate, invalid_permission, invalid_requires, invalid_merge, unserializable_merge, not_in_lens, validateRule, validateRuleInLens, validateActionRule. Jobs: merge changes into a record without mutating inputs, append or dedupe an array field during a transition, verify a transition is JSON-persistable, validate a tenant-configured lifecycle rule before saving to the DB, scope predicates to a lens allowlist.

## Glossary

- **Merge:** `to.merge` property on `ToSide` — either a serializable `MergeStrategy` keyword/object or a non-serializable callback `(record: R, changes: Partial<R>) => R`.
- **MergeStrategy:** JSON-serializable merge union: `'spread'`, `'deepMerge'`, `{ kind: 'append'; path: string }`, or `{ kind: 'appendUnique'; path: string }`.
- **applyMerge:** Pure function producing the merged target record `next` from `(merge, record, changes)` without mutating `record` or aliasing `changes`.
- **spread:** Default `MergeStrategy` performing shallow overwrite `{ ...record, ...changes }` (replaces nested objects wholesale).
- **deepMerge:** Recursive object merge via lodash `mergeWith` on deep-cloned inputs, replacing arrays wholesale rather than index-merging.
- **append:** Field-scoped array strategy `{ kind: 'append', path }` that spreads remaining `changes` and concatenates `changes[path]` onto `record[path]` (coercing scalars to single-element arrays).
- **appendUnique:** Field-scoped array strategy `{ kind: 'appendUnique', path }` that appends like `append` and deduplicates using deep equality (`lodash-es` `uniqWith` + `isEqual`).
- **isSerializableMerge:** Returns `true` iff `typeof merge !== 'function'` (`undefined` and all `MergeStrategy` values are serializable).
- **isSerializable:** Returns `true` iff `transition.to.merge` is serializable (predicates and `ActionRule` permissions are always plain JSON).
- **validateTransition:** Non-throwing authoring validator run on save before persisting a transition, returning `ValidationResult` (`{ ok, errors }`).
- **ValidateOptions:** Options `{ predicateLens?, permission?, requireSerializable? }` controlling field-scope, permission-resource, and serializability checks in `validateTransition`.
- **predicateLens:** Optional json-rules `Lens | LensNarrowing` passed to `validateRuleInLens` to restrict which fields/relations a tenant predicate may reference (field scope, not authz).
- **ValidationResult:** Re-exported json-rules result shape `{ ok: boolean; errors: ValidationIssue[] }`.
- **ValidationIssue:** Re-exported json-rules issue shape `{ path: string; message: string; code: string }`.

## 1. What this Warden covers

This Warden owns how proposed `changes` become the resulting record (`applyMerge`, `Merge`, `MergeStrategy`), persistence/serializability checks (`isSerializable`, `isSerializableMerge`), and save-time authoring validation for tenant-configured transitions (`validateTransition`, `ValidateOptions`, `ValidationIssue`, `ValidationResult`, and all validation error codes).

**When NOT to speak:**
- Do NOT speak on evaluating transitions at runtime (`checkPath`, `checkTransition`, `available`, `eligible`, `describe`, `Reason`, or `TransitionMap` structure) — hand off to `lifecycle-guards`.
- Do NOT speak on runtime permission execution, `makeAuthorize`, `Authorize`, `Actor`, `bridgeDataOf`, or `from.permission` vs `to.permission` placement — hand off to `transition-authorization`.

## 2. The domain

Because predicates (`Condition`), permissions (`ActionRule`), `requires` (`Include`), and keyword merge strategies are plain JSON, a transition configuration can be stored per tenant in a database and edited in a UI without deploys. Two safeguards make that surface safe:

1. **Deterministic, pure merging (`applyMerge`):**
   - `to.merge` defines how `changes` transform `record` into `next` before `to.predicate` and `to.permission` run.
   - All built-in `MergeStrategy` forms are JSON-serializable and never mutate `record`; `deepMerge` and array strategies deep-clone inputs so mutating the output never leaks back into `record` or `changes`.
   - Code-only callers may pass a callback `(record, changes) => next`, which is the **only** non-serializable escape hatch (`isSerializable` checks `to.merge` alone).

2. **Non-throwing save-time validation (`validateTransition`):**
   - Never throws, even on malformed runtime/JSON payloads (missing sides, non-object `requires`, malformed permission combinators like `{ any: 'x' }`).
   - Composes three validators into one `ValidationResult`:
     - **Predicates:** delegates to json-rules `validateRule` and (when `predicateLens` is passed) `validateRuleInLens` — enforcing tenant field/relation allowlists (including rejecting paths past a to-many relation with `not_in_lens`, guiding authors to `arrayOperator`).
     - **Permissions:** delegates to `@inixiative/permissions` `validateActionRule(rule, options.permission)` — always enforcing shape and positive `{ rule }` conditions, and when `permission: { schemaMap, resource }` is passed, also checking everything a permissions check refuses at that resource (including reads outside the resource's lens).
     - **Structure, `requires`, and `merge`:** checked directly with transitions' own error codes, plus `unserializable_merge` when `requireSerializable: true`.

### Merge strategy — sibling comparison

| Member | Use when | Not when |
|---|---|---|
| `undefined` / `'spread'` | Standard flat field updates (`{ status: 'approved' }`), shallow overwrite, nested objects should replace wholesale | Merging nested config keys selectively (`'deepMerge'`) or appending to an array (`append`/`appendUnique`) |
| `'deepMerge'` | Updating nested keys inside a JSON/settings object while preserving sibling nested keys (arrays are replaced wholesale, inputs deep-cloned) | Appending elements to an array field (`append`/`appendUnique`) or needing shallow replacement |
| `{ kind: 'append', path }` | Appending incoming item(s) onto an array at a top-level or dot-nested `path` (duplicates allowed; scalars coerced to 1-element array) | Deduplicating entries (`appendUnique`) or replacing the array wholesale (`'spread'`/`'deepMerge'`) |
| `{ kind: 'appendUnique', path }` | Appending onto an array at `path` while deduplicating by deep equality (`isEqual`) | Order-preserving duplicates are meaningful (`append`) |
| Callback `(record, changes) => R` | Code-defined transitions needing computed arithmetic or multi-field transforms (e.g. `n: rec.n + ch.n`) | Tenant-stored / DB-persisted transitions — fails `isSerializable` and `validateTransition(..., { requireSerializable: true })` |

### Validation options — sibling comparison

| Option on `validateTransition` | Use when | Not when |
|---|---|---|
| `{}` (no options) | Checking structural/syntax validity of predicates, permission shape + positivity, `requires`, and `merge` | Persisting untrusted tenant rules (missing field-scope, schema-map permission checks, and serializability gate) |
| `{ predicateLens }` | Scoping `from.predicate` and `to.predicate` to a tenant/model field & relation allowlist (blocks to-many path traversal with `not_in_lens`) | Controlling actor authorization (lenses are field-scope only — use `permission` + `makeAuthorize`) |
| `{ permission: { schemaMap, resource } }` | Validating each side's `permission` against the exact `SchemaMap` resource (catches nonexistent columns / out-of-lens reads in `{ rule }`) | Checking syntax without a `SchemaMap` available |
| `{ requireSerializable: true }` | Saving a transition to DB / sending over wire / accepting UI-edited tenant configs | Code-only transitions intentionally using a callback `to.merge` |

## 3. Everything that exists here, by class

### Class merge-strategies

- **applyMerge** `src/merge.ts#applyMerge` [primitive] Produces the merged record `next` from `(merge, record, changes)` using a keyword `MergeStrategy` (default `'spread'`) or custom callback without mutating `record` | Say: "apply transition merge to record and changes", "compute post-transition state" | Use: `const next = applyMerge({ kind: 'appendUnique', path: 'tags' }, record, { tags: ['vip'] })` | Reach: `import { applyMerge } from '@inixiative/transitions'`
- **MergeStrategy** `src/types.ts#MergeStrategy` [type] Union of JSON-serializable merge strategies: `'spread' | 'deepMerge' | { kind: 'append'; path: string } | { kind: 'appendUnique'; path: string }` | Say: "serializable merge keyword type", "array append merge config" | Use: `const merge: MergeStrategy = { kind: 'append', path: 'box.items' }` | Reach: `import type { MergeStrategy } from '@inixiative/transitions'`
- **Merge** `src/types.ts#Merge` [type] Union `((record: R, changes: Partial<R>) => R) | MergeStrategy` accepted by `ToSide.merge` and `applyMerge` | Say: "to.merge field type", "merge callback or strategy" | Use: `const merge: Merge<Doc> = (rec, ch) => ({ ...rec, count: rec.count + (ch.count ?? 0) })` | Reach: `import type { Merge } from '@inixiative/transitions'`

### Class tenant-config

- **isSerializable** `src/serializable.ts#isSerializable` [helper] Returns `true` iff `transition` can be persisted as JSON (delegates to `isSerializableMerge(transition.to.merge)`) | Say: "can this transition be saved to the database", "check if transition is pure data" | Use: `if (!isSerializable(edge)) throw new Error('must use keyword merge')` | Reach: `import { isSerializable } from '@inixiative/transitions'`
- **isSerializableMerge** `src/merge.ts#isSerializableMerge` [helper] Returns `true` iff `merge` is `undefined` or a `MergeStrategy` (i.e. `typeof merge !== 'function'`) | Say: "check if a merge strategy is serializable", "reject merge callbacks" | Use: `isSerializableMerge(side.merge)` | Reach: `import { isSerializableMerge } from '@inixiative/transitions'`

### Class authoring-validation

- **validateTransition** `src/validate.ts#validateTransition` [primitive] Non-throwing save-time validator for a single `Transition`, validating `from`/`to` predicates (with optional `predicateLens`), permissions (shape + optional `permission: { schemaMap, resource }`), `requires`, `merge`, and optional `requireSerializable` | Say: "validate a transition before saving", "lint tenant lifecycle config" | Use: `const res = validateTransition(edge, { predicateLens, permission: { schemaMap, resource: 'db:Inquiry' }, requireSerializable: true })` | Reach: `import { validateTransition } from '@inixiative/transitions'`
- **ValidateOptions** `src/validate.ts#ValidateOptions` [type] Configuration `{ predicateLens?: Lens | LensNarrowing; permission?: { schemaMap: SchemaMap; resource: string }; requireSerializable?: boolean }` for `validateTransition` | Say: "options for validateTransition", "predicateLens and permission validation config" | Use: `const opts: ValidateOptions = { predicateLens: lens, permission: { schemaMap, resource: 'db:Doc' }, requireSerializable: true }` | Reach: `import type { ValidateOptions } from '@inixiative/transitions'`
- **ValidationResult** `src/validate.ts#ValidationResult` [type] Re-exported `@inixiative/json-rules` result `{ ok: boolean; errors: ValidationIssue[] }` returned by `validateTransition` | Say: "transition validation result shape", "ok and errors list" | Use: `const result: ValidationResult = validateTransition(edge)` | Reach: `import type { ValidationResult } from '@inixiative/transitions'`
- **ValidationIssue** `src/validate.ts#ValidationIssue` [type] Re-exported `@inixiative/json-rules` issue `{ path: string; message: string; code: string }` describing one authoring error | Say: "single validation error item", "path message code issue" | Use: `for (const issue: ValidationIssue of result.errors) console.error(issue.path, issue.code, issue.message)` | Reach: `import type { ValidationIssue } from '@inixiative/transitions'`

## 4. The specifics, in full

### Exact `applyMerge` behavior & immutability invariants (`src/merge.ts`)

```ts
export const applyMerge = <R extends Row>(
  merge: Merge<R> | undefined,
  record: R,
  changes: Partial<R> = {},
): R
```

- **Callback (`typeof merge === 'function'`):** calls `merge(record, changes)` directly and returns its result.
- **`undefined` or `'spread'`:** returns `{ ...record, ...changes }`. Shallow copy; nested objects in `changes` overwrite nested objects in `record` wholesale.
- **`'deepMerge'`:** runs `mergeWith(cloneDeep(record), cloneDeep(changes), replaceArrays)`:
  - Clones **both** `record` and `changes` so the returned object shares no nested object/array references with `changes` (preventing aliasing mutation bugs).
  - `replaceArrays` replaces arrays wholesale whenever `Array.isArray(source)` (never index-merges arrays).
- **`{ kind: 'append' | 'appendUnique', path }`:**
  - Deep-clones `{ ...record, ...changes }` as `base` so all other fields in `changes` apply via spread while `record` is never mutated.
  - Reads `get(record, path)` and `get(changes, path)` using lodash path resolution (supports nested dot paths like `'box.items'`).
  - Coerces values via `toArray`: `Array.isArray(v) ? v : v === undefined ? [] : [v]` (so passing a scalar `{ tags: 'b' }` appends `'b'`).
  - Concatenates `[...toArray(old), ...toArray(incoming)]`; for `'appendUnique'`, deduplicates with `uniqWith(merged, isEqual)` (deep equality, works for objects like `{ id: 1 }`).
  - Writes the result with `set(base, path, ...)`.

### 4b. Code entries

- **assertTransition** `apps/api/src/lib/permissions/assertTransition.ts#assertTransition` export const assertTransition = async (
- **fieldIs** `packages/permissions/src/transitions/utils.ts#fieldIs` export const fieldIs = (field: string, value: string): Condition => ({
- **creating** `packages/permissions/src/transitions/utils.ts#creating` export const creating: Condition = { field: 'id', operator: Operator.notExists };
- **updating** `packages/permissions/src/transitions/utils.ts#updating` export const updating: Condition = { field: 'id', operator: Operator.exists };
