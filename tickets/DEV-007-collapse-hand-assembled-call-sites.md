# DEV-007 — Collapse hand-assembled call sites

**Status:** Not started · **Line:** DEV · **Priority:** Medium · **Created:** 2026-12-29 · **Related:** AUTH-016, DEV-004, FE-003

## Context

The primitives with the smallest call sites are driven by a registry or the schema map and have a fence: routes (`createRoute`, `makeController`), factories, `paginate`, jobs. A caller declares and the rest derives; the wrong path fails CI.

The call sites below are assembled by hand instead. Each is a place where the caller writes something the system already knows. Most are in `packages/ui`. AUTH-016 covers the permission-check call sites and is not repeated here.

Counts are from `main` at `d416f1514`, non-test files.

## Items

Ordered by how much they remove.

### 1. Per-owner query files (`packages/ui/src/lib/*ContextQueries.ts`)

Eight files, 992 lines, 101 distinct per-owner SDK names (`meReadManySegments`, `organizationReadManySegments`, `spaceReadManySegments`, and each one's `…QueryKey`). Every file repeats the user, organization and space branch for each operation. `segmentContextQueries.ts` imports 18 names for three queries.

The operation ids follow one pattern: owner, verb, resource. The owner branch is derivable from the id.

**Direction:** generate an owner-keyed operation map beside the SDK (the SDK already has hand-written, endpoint-derived output in `packages/sdk/src/lenses`), so a context query names the resource and the verb and the owner comes from the tenant context. `makeContextQueries` keeps its four-branch dispatch in one place.

### 2. `apiQuery` lambdas

28 of 32 `apiQuery` calls wrap the SDK function in a lambda annotated with `Parameters<typeof fn>[0]`; 4 pass the function itself. `Parameters<typeof …>` appears 84 times under `packages/ui/src` and `apps`. `apiQuery` already takes its variables from `queryKey[0]`, which carries the path, so the lambda restates the key.

**Direction:** one helper that takes the SDK function, its key function and the variables and returns the slot. Then a CI rule that refuses `apiQuery((`. Item 1 removes most of these sites outright; do it first.

### 3. Typed hooks and locked reads

- `registerDbHook` has a generic row type that is not tied to its `model` argument. 1 of 69 registrations passes it. `apps/api/src/hooks` holds 148 `as` casts.
- `db.findForUpdate` returns `unknown[]` unless told otherwise. 25 of 44 calls pass the row type by hand.
- `db.delegate` takes a string and returns an untyped delegate. 37 calls.

`packages/db/src/test/factoryTypes.ts` already derives `ModelOf<K>` and `CreateInputOf<K>` from `Prisma.TypeMap`.

**Direction:** an overload of `registerDbHook` for one model name that types `result`, `previous` and `args` from the type map (several models and `'*'` stay as they are); `findForUpdate<K extends ModelName>` returning `ModelOf<K>[]`; `delegate<K>` returning that model's delegate. The schema has no `@map` columns today, so a raw `SELECT *` row matches the model's field names; if one is added, `findForUpdate` needs to translate.

### 4. One lock entry point

`withOwnerLock` and `confirmFileVersion` end with the same nine lines: inside a transaction call `db.withLockUntilSettled`, otherwise `makeLock`, acquire, run, release in `finally`. The caller should not ask `db.isInTxn()` to pick a lock.

**Direction:** `db.withLock(lockOptions, fn, acquireOptions)` makes that choice. Both callers shrink to their options.

### 5. Sided lenses

`customerListFilterLens` and `providerListFilterLens` (`customerRelationshipSchemas.ts`, 34 lines) are the same lens with `customer` and `provider` swapped. One is declared with `satisfies LensNarrowing`, the other with `: LensNarrowing`.

**Direction:** one function of the side.

## Not in this ticket

- **Factory context keyed by relation.** The context holds one row per model, so two parents of one model collide and `factory.ts` carries the special cases. Keying by relation would remove them. That is a design change to a primitive that works, not a cleanup.
- **The generated client's per-call `baseUrl` and `querySerializer`.** `makeAuthenticatedApiFetch` builds a client per call and re-forces both because the generated functions override them. Fixing it at generation would let the generated options helpers be used directly. Depends on what the generator allows.

## Open

- Whether the owner-keyed map in item 1 is generated from the OpenAPI document or from the SDK's exported names, and where it lives.
- Whether a typed hook should see `args.data` as the union Prisma gives it (scalar foreign key or nested `connect`), which keeps `extractRelationId`, or a narrowed shape.
- Order: item 1 before item 2. Items 3, 4 and 5 are independent.

## Provenance

Raised in a review of primitive call sites on 2026-12-29 (Aron with Claude).
