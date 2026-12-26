# DB-002: findForUpdate upserting mode — fence the key, not the row

**Status**: Done. Upsert locks cover missing rows. Caller migrations are listed under follow-ups. [Merged code](https://github.com/inixiative/template/commit/36bfe1f92fecb4de348da0f8dae0ce22d1b63384)
**Assignee**: Aron
**Priority**: High
**Created**: 2026-09-24
**Updated**: 2026-12-26

---

## Problem

`db.findForUpdate(model, where)` runs `SELECT * ... FOR UPDATE`. On a row that exists, that
serializes writers. On a row that does not exist yet it locks nothing — Postgres has no gap locks,
and READ COMMITTED would not take them anyway — so find-then-create inside `db.txn` races: two
callers both read nothing and both insert. Call sites patch that locally with a bare `.upsert(` or
by catching the unique violation (`isUniqueConstraintError` / `P2002`), re-reading and retrying.
Each patch is a per-call-site answer to a primitive's gap.

## The rule

1. **Lock, then fence.** Take a Redis lock on the where-key first, then run the `SELECT ... FOR
   UPDATE`. Querying first lets both callers see nothing before either locks.
2. **Release on `onFinally`.** The lock drops when the transaction ends, commit or rollback —
   after the database transaction has settled (a release before commit lets a waiter read
   pre-commit state) and before the on-commit callbacks (a release behind slow side effects stalls
   every waiter).
3. **Waiter timeout < transaction timeout.** A waiter holds an open transaction. It waits
   `waitMs` (default 3000ms, under the client's 30s transaction timeout) and then throws
   `FindForUpdateLockTimeoutError`, rolling back rather than letting the transaction timeout fire.

## What changed

- `db.onFinally(fns)` — `packages/db/src/client.ts`. A queue on the open transaction
  (`OpenTransaction.finallyFns`), drained in a `finally` around `db.raw.$transaction(...)` — i.e.
  after it resolves or rejects — and before the on-commit batches. All callbacks run; failures are
  logged, never thrown. Throws outside `db.txn()`, like `onCommit`.
- `db.findForUpdate(model, where, { upserting: true, waitMs? })` — same return type (0 or 1 rows).
  Validation, key and wait live in `packages/db/src/lock/`:
  - `findForUpdateLockIdentifier.ts` — rejects an empty where and any value that is not a scalar
    equality (arrays, operator objects, `null`, `undefined`); identifier is
    `<Model>:<sha256 of the key-sorted entries>`. Since INFRA-034 one field may list values as
    `{ in: [...] }` (`findForUpdateLockIdentifiers`, one identifier per value).
  - `acquireFindForUpdateLock.ts` — `{ service: 'find-for-update', ttlMs: 10_000, heartbeatMs:
    3_000 }`, polls every 25ms until `waitMs`. Since INFRA-048 the identifiers the transaction does
    not hold yet are one lock set, held through `holdLockSetUntilSettled` in `holdLockUntilSettled.ts`
    (released on the transaction's finally queue; a key the same transaction holds is joined, not
    re-acquired, `OpenTransaction.heldLocks`).
  - `findForUpdateLockTimeoutError.ts` — exported from `@template/db`; `(model, identifier, waitMs)`,
    and the API answers it 409 since INFRA-048.
- `makeSingletonJob` already runs on `makeLock` (owner-checked refresh, fenced release) — no
  change. `makeSupersedingJob` / lanes keep latest-wins semantics.
- CI: `scripts/ci/rules/find-or-create-uses-find-for-update-upserting.sh` — per-file ratchet vs the merge base on
  `.upsert(`, `P2002` and `isUniqueConstraintError(` (tests, factories, seeds, generated code and
  the helper's definition exempt; comment lines not counted).
  Since 2026-11-22 (Aron: "yes change ci") the rule is `no-unique-violation-catches.sh` and counts
  only `P2002` and `isUniqueConstraintError(`: create-if-missing on a unique key is an upsert, and
  soft-delete models keep plain uniques so an upsert revives a tombstone.
- Docs: `docs/claude/DATABASE.md` — finally callbacks, create-if-missing.

## Tests

- `packages/db/src/test/onFinally.test.ts` — runs after commit (sees the committed row), runs on
  rollback with the error propagating, one throwing callback does not stop the rest, runs before
  on-commit callbacks, nested `db.txn` registers on the outer.
- `packages/db/src/test/findForUpdateUpserting.test.ts` — 5 concurrent create-if-missing on one
  email produce one row and no P2002 (fails with P2002 when the acquire is removed); waiter
  timeout throws `FindForUpdateLockTimeoutError`; re-entrant
  fence does not deadlock; key is order-independent; validation rejects arrays/`in`/operators/
  null/undefined/empty.

## Follow-ups

- Migrate the existing ratcheted call sites (`hooks/userEmailContact/hook.ts`, `lib/observe.ts`,
  `jobs/outbox/accumulator.ts`) where the upsert is covering a create race rather than expressing
  an idempotent write.

## Also landed

- `db.txn(fn, { maxWait })` passes through to Prisma's interactive transaction beside `timeout`
  (nested calls reuse the outer transaction and ignore both). Test: `transactions.test.ts`.
- `fetchThroughCache()` / `upsertCache()` meter writes over 256KB: `cache.value.large` and
  `cache.value.large.bytes` counters tagged by domain and writer, plus a `cache.large_write` warn
  record carrying the full key and ttl. Reporting only; the write still lands. Counters go through
  the new `incrementCounter` in `@template/shared/telemetry`, beside `recordDuration`.

## Related

- DB-001 (transaction identity in mutationLifeCycle)
