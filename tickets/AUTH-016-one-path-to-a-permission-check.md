# AUTH-016 — One path to a permission check

**Status:** Not started · **Line:** AUTH · **Priority:** Medium · **Created:** 2026-12-29 · **Related:** #405, AUTH-008

## Context

The model is right: hydrate a record, or build a pseudo-record for a row that does not exist yet, and hand it to the engine. The call sites are uneven.

- The API has wrappers that take a plain row: `validateRecordPermission`, `validateRecordsPermission`, `holdsOnRecord`, `validatePseudoRecordsPermission`. A caller that uses them writes one line and never names `HydratedRecord`.
- Callers that do not use them cast. `as HydratedRecord` or `as unknown as HydratedRecord` appears 34 times in 20 non-test files. About 20 of those are in `packages/ui`, where `canActOnRecordIfPresent` and `permissions.check` take a `HydratedRecord` and SDK response types are not assignable to it.
- Pseudo-records are written by hand. `id: ''` appears 17 times in 16 non-test files (`createToken`, `validateIntegrationRole`, `upsertResourceSettings`, `readResourceSettings`, `createInquiry`, `createProject`, `artifactPseudoRecord` and others). Each caller decides which fields the rule will read. `artifactPseudoRecord` also sets `effectiveReadAccess` and `effectiveOperateAccess` itself.
- Routes already get create checks from `validateDeferredCreatePermission` (#405). Services that check a create themselves do not go through it.
- The client fills relations model by model in `packages/ui/src/lib/hydrateRecordForPermissions.ts` (248 lines). The server derives the same from the schema map.

A cast compiles for any object. A record missing a field its rule reads is not a type error; the check denies. An agent or a new contributor takes the first path that type-checks, and the cast makes every path type-check.

## Direction

Proposal, not decided.

1. **UI check takes a plain record.** `canActOnRecordIfPresent` (and whatever pages call directly) accepts `Record<string, unknown>`, as the API wrappers do. Pages stop naming `HydratedRecord`.
2. **One pseudo-record constructor.** A single function builds the pseudo-record for a model from the columns the caller has: the empty `id`, discriminator defaults, ancestor owner columns, column defaults the rule may read. Services call it, or call `validatePseudoRecordsPermission`, and stop writing `{ id: '', ...row }`. `artifactPseudoRecord` becomes a call to it.
3. **Fence the rest.** A CI rule refuses `as HydratedRecord` and a literal `id: ''` outside the authz primitive's own files.

## Open

- Can the client hydrate from the schema map the server uses, or does it stay a separate implementation because it fills from tenant context instead of the database?
- Which column defaults belong in the constructor. `artifactPseudoRecord` hard-codes `private` for both access columns; whether that is the column default or a rule-specific choice decides whether it can be generic.
- Whether the pseudo-record should carry a type per model (the fields its `create` rule reads), so a missing field is a compile error instead of a denial.
- `assertTransition` and `validateEntitlementGrants` cast inside the primitive. In scope only if the constructor makes those casts unnecessary.

## Provenance

Raised in a review of permission call sites on 2026-12-29 (Aron with Claude). Counts are from `main` at `d416f1514`.
