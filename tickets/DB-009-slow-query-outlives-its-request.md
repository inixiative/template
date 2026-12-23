# DB-009: A slow query keeps its connection after the request gives up

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: Low
**Created**: 2026-12-23
**Updated**: 2026-12-23
**Related**: OTEL-001 (slow query and connection pool metrics), `packages/db/src/client.ts`

---

## Why this waits

No real query has caused trouble, and a limit needs a measured reason. Bring it back when a slow
query or a full connection pool shows up, or before the first launch with real users.

## Problem

Nothing in the repo limits how long one query may run. When a caller gives up, the query runs on
until it finishes and keeps its connection. Enough of those at once use up the pool, and nothing
limits how long later requests wait for a free connection either.

Measured on 2026-12-23, on a pool of one connection:

| Set-up | 4-second query |
|---|---|
| Prisma transaction limit of 1 second | Ran to the end; the error came after 4.1 seconds |
| `statement_timeout` of 1 second on the `PrismaPg` adapter | Stopped after 1.0 second, Postgres code 57014 |

So the 30-second `transactionOptions` limit in `client.ts` does not stop a slow query. It only
rejects the result afterwards.

`paginate` runs its `findMany` and `count` together, so one slow list search can hold two
connections.

## Before choosing a number

1. Measure the slowest legitimate query in the API and in the worker. The limit is per query, so a
   long job made of short queries is safe; one large query, as in a segment reconcile, may not be.
2. Check what the database host already limits.

## Likely shape

- An environment value beside `DB_POOL_MAX`, passed to `PrismaPg` in `createClient`. The API and the
  worker run as separate processes, so each can have its own value, or none.
- **Never in `DATABASE_URL`.** `prisma-ddl` connects with the same URL, and a limit there could
  cancel a concurrent index build during a deploy and leave an invalid index.
- A clear error for code 57014.
- Decide whether waiting for a free connection needs a limit too (`connectionTimeoutMillis`).
- Connection poolers such as PgBouncer may refuse startup options; check with the host first.

## Done when

- The chosen limit comes with the measurements behind it.
- A test shows a query over the limit is stopped and its connection is free again.
- `db:deploy` still builds concurrent indexes with no limit.
