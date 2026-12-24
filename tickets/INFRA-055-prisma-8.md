# INFRA-055 — Prisma 8, in every library and the template

**Status:** 🆕 Not Started, not needed yet (Aron, 2026-12-24) · **Line:** INFRA · **Priority:** Low · **Related:** field-map, json-rules, prisma-ddl, prisma-raw-where, prisma-map

## Context

Aron, 2026-12-23: "let's get a ticket into the template for Prisma 8 support, I think: all the
libraries and the template itself."

Prisma 8.0.1 is out. It is a new library, not a version bump: a Prisma 7 app does not run on it
unchanged. Facts below are from Prisma's own guides and the 8.0.1 package, read 2026-12-23 and 24.

**There is time.** Prisma 7 gets bug and security fixes until **22 June 2028**, and no new features from
Prisma's team. Aron, 2026-12-24: "we don't have to get to Prisma 8 just yet." / "We should probably let
them land a little bit more."

## When we pick this up

1. **Check the latest Prisma version first.** Everything below was read and tested on **8.0.1**, two days
   after its release. Read the release notes since then, and correct this ticket before planning from it.
2. **Go through every row of [What Prisma 8 adds](#what-prisma-8-adds)** and note beside it: still true,
   changed, or better now, and whether we take it, keep ours, or skip it, with the reason.
3. **Retest the blockers:** JSON filters, list filters, soft delete on included rows, two
   `@@discriminator` lines, and variants that share a key column.

## 7 to 8

| Prisma 7 | Prisma 8 |
|---|---|
| A generated `PrismaClient` | No generated client: `postgres({ url, contract })` returns `db` |
| `prisma generate` | `prisma contract emit`, which writes `contract.json` and `contract.d.ts` |
| `findMany({ where, include })` | `db.orm.public.User.where(…).include(…).all()` |
| `$extends` | Not coming back. Middleware objects, and classes of your own over a model |
| `$queryRaw` | ``db.raw.sql`…` `` |
| `$transaction(fn)` | `db.transaction(fn)` |
| Driver adapters | A `pg` pool passed to `postgres()` |
| `db push` | `db init`, then `db update` |
| `migrate dev`, `migrate deploy` | `migration plan`, `db migrate` |
| `prisma/migrations` | Not read. `db sign` adopts a database as it is; new migrations live in `migrations/` |

- **PostgreSQL is finished** and needs version 15 or later. **MySQL and SQLite are early access**
  (`8.0.1-ea.0`).
- **Node** 22.18+, 24.11+ or 26+, and TypeScript 5.9+ with `strict`.
- **7 and 8 can run side by side** on one PostgreSQL database, moving one route at a time, while 7
  keeps the migrations until the last step. Prisma's guide covers PostgreSQL only.

## What Prisma 8 adds

| Feature | What it is | For us |
|---|---|---|
| **Polymorphic models** | `@@discriminator(type)` on a base model, `@@base(Task, "bug")` on each variant. Rows read back as a typed union. | Not a replacement for ours. See [Polymorphism](#polymorphism). |
| **Annotations** (the tagging) | A typed note on one query, made with `defineAnnotation` and attached with `meta.annotate(…)` or `.annotate(…)`. Middleware reads it. Each one says whether it goes on reads, writes or both. | Could carry the actor, the reason for a write, a trace id, or "include deleted" to our middleware. |
| **Cache middleware** | Opt a read in with `cacheAnnotation`; a write drops named keys with `invalidateAnnotation` after its commit. Tags work only with a store that indexes them. The built-in store is per process. | Compare with our Redis cache; it needs a store of ours to be shared. |
| **Lifecycle hooks** | Middleware sees each statement, ORM call and transaction start and end. `activityFinalized` runs once it is `committed`, `rolled-back` or `unknown`. | Could carry `db.onCommit`. Not a replacement for our mutation hooks. See [Lifecycle hooks](#lifecycle-hooks). |
| **Row locks** | `forUpdate()`, `forNoKeyUpdate()`, `forShare()`, `forKeyShare()`, with `nowait` or `skipLocked`. Not together with `include()`. | Replaces the raw `FOR UPDATE` in `packages/db/src/client.ts`. |
| **Nested transactions** | `tx.transaction(…)` is a savepoint: an inner failure undoes only the inner work. | To consider, only if we need it. See [Nested transactions](#nested-transactions). |
| **Mixins** | `model mixin Timestamps { … }`, included in a model with `+Timestamps`. | At most the timestamps. Aron prefers fields written out in each model. |
| **Query fragments and custom collections** | A reusable filter for every model with a given field, and our own methods on a model. | Prisma's suggested home for soft delete. Each query has to ask for it, so it is not enough alone. |
| **More indexes in the schema** | Expression and full-text indexes, row-level security, and your own `@@check`. | Overlaps `prisma-ddl`. |
| **Typed JSON** | A `type Address { … }` block is a typed field stored as `jsonb`. | Overlaps the typed Json columns in `field-map`. |
| **Safer writes** | `deleteAll()` and `updateAll()` need a `where`, and an `undefined` filter value is refused. | Takes away a class of mistakes. |
| **TypeScript migrations** | Data steps run in the same transaction. Two branches that each add a migration are planned as a graph. A database can refuse anything but reviewed migrations. | Replaces our migration scripts. |
| **Extensions** | Better Auth, `pg_trgm`, `pgvector`, PostGIS, `citext`, `ltree`. Community: Zod for `jsonb`, audit log, OpenTelemetry, Sentry. | We use Better Auth and `pg_trgm`. |

A second kind of tag, `` sql`…` ``, marks SQL inside the schema, in defaults, checks and index conditions.
Prisma 7's `dbgenerated("…")` becomes one.

### What it takes away

- **Filters inside JSON** (`path`, `string_contains`, `array_contains`): a `Jsonb` field compares only as a
  whole. This hits multi-select attributes and every `json-rules` rule on a Json column.
- **List filters** (`has`, `hasSome`, `hasEvery`, `isEmpty`). We use them on `componentSlugs`.
- **Why both are missing:** Prisma 8 is a rewrite and these were not rebuilt in time, not rejected. Its
  release plan (October 2026) puts "JSON filters and list filters" after the stable release, and the pull
  request for list filters, prisma/orm#29834, had stalled since July. Expect them back.
- **Until then both need raw SQL,** so `toSql` is the likelier path for `json-rules` than a new `toPrisma`.
- **Soft delete and lifecycle hooks** will never be in Prisma's core (their ADR 293), nor will `$extends`
  (ADR 289).
- **A middleware that filters by tenant or `deletedAt` misses included rows.** Prisma's docs warn about
  this. Ours must cover them, so ours has to walk the whole statement.
- **`P2002` and `P2025` codes.** Errors carry `sqlState` (`23505` for a unique violation).
- **Nested `upsert`**, and `set` on a relation.

### Lifecycle hooks

Aron, 2026-12-24: "our lifecycle stuff is probably just ahead of Prisma. Maybe not." For writes it is, on
8.0.1. Prisma is ahead on what it can see.

| | Ours (`registerDbHook`, `db.onCommit`) | Prisma 8 middleware |
|---|---|---|
| Registered for | A model and an action, or every model | Every statement, ORM call and transaction; the hook picks out what it wants |
| Row before and after the write | Both, as `previous` and `result` | The result only. The old row is ours to fetch |
| Change or refuse a write | Yes, on the model's own fields | Yes, on the SQL tree or its parameters |
| After commit | `db.onCommit`, dropped on a rollback | `activityFinalized`, which is also told `rolled-back` or `unknown` |
| Reads and raw SQL | Telemetry only: our Prisma extension times every operation, raw SQL under the name `raw`. No mutation hook runs | Seen by every middleware |

On Prisma 8 our hooks would sit on top of its middleware. What we would gain is the outcome after a rollback.
Seeing raw SQL adds little beyond telemetry: a statement does not say which rows it changed, so a real hook
is hard to write for it (Aron, 2026-12-24). The `db` proxy passes raw SQL straight through today, and could
run something there if we ever need it.

### Nested transactions

Not needed yet: no code we found catches an inner failure and carries on. A case would be an import that
keeps 499 rows when one fails.

- **Today** an inner `db.txn` joins the outer one. That stays the default.
- **Prisma 7 can already do it** (since 7.5). Tested on 7.10.1: the inner failure undid only the inner
  write, and the outer transaction saved. So this does not have to wait for Prisma 8.
- **Shape:** `db.txn(fn, { nested: true })` opens a level one deeper than the current one. Each level keeps
  its own list of what it deferred: `onCommit` work, cache keys to clear, `finally` work and locks.
- **When a level succeeds,** its list moves up to the level above. **When it fails,** its list is dropped
  with its writes, so no webhook goes out for a write that was undone. Only the outermost commit runs
  anything.
- **To settle first:** which locks can be let go when an inner level fails, and whether the mutation
  extension still matches a nested write to its transaction.

### Polymorphism

**Decided (Aron, 2026-12-24): false polymorphism stays, and Prisma's does not replace our system.** "I think
our false polymorphism is honestly really sweet… I'm convinced with false. It's pretty easy to use."

Prisma's version describes one record with several shapes (a `Task` that is a `Bug` or a `Feature`). Ours
describes a row that points at one of several models. Aron asked whether dual polymorphism could use their
notation. Tested on 8.0.1 and PostgreSQL 18:

| Test | Result |
|---|---|
| Our false polymorphism as it is: enum and optional typed keys | **Works.** The tables and the composite key are created, and so is a check on the keys, which we do not have today. |
| Dual in their notation, one side, each arm with its own column | Works. The plain id survives deleting the target, and an unknown type is refused. |
| Two arms that share `organizationId` with different foreign keys (`Organization` and `Space`) | **Refused:** `PSL_FOREIGN_KEY_CONFLICT_ON_STI_VARIANT`. |
| Two sides, so two `@@discriminator` lines | **The second is ignored without an error.** |
| A `User` row that also carries an organization key | PostgreSQL accepts it. Our hook, which refuses it today, is still needed, or a `@@check`. |

None of our five dual models fits. `Inquiry`, `Entitlement` and `RuleReference` have two sides, and
`Setting` and `AuditLog` have arms that share `organizationId`. Look again if Prisma lifts both limits.

Maturity is unclear: Prisma's October post calls polymorphism experimental, and the 8.0.1 docs put no such
label on it.

**Add database checks for the polymorphic keys** (Aron, 2026-12-24). Today only a hook refuses a row whose
keys do not match its type, so raw SQL can write one.

- Generate one check per axis from `PolymorphismRegistry`: the type's own keys are set, and every other key
  on that axis is empty.
- **It does not need Prisma 8:** `prisma-ddl` declares checks on Prisma 7. On Prisma 8 they become `@@check`.
- **Dual axes need a looser check:** a typed key goes null when its target is deleted, and the plain id stays.
- `docs/claude/HOOKS.md` and the comment in `packages/db/src/registries/falsePolymorphism.ts` say the
  database already enforces this. Correct them, or make them true with this work.

## Shape

Libraries first, each at its own level, keeping Prisma 7 until every app is off it. The template last.

| Library | What it reads from Prisma | Work |
|---|---|---|
| `field-map` | The Prisma 7 client's runtime data model, or a Prisma 6 or 7 schema's text | A reader over `contract.json`. First, since the others read its map. |
| `json-rules` | Writes the `where` objects `toPrisma` returns | A form for Prisma 8's chained queries, or `toSql` through its raw lane. Prisma 8 has no JSON or list filters, which favours `toSql`. **To decide with Aron.** |
| `prisma-raw-where` | Rewrites Prisma 7's SQL inside a driver adapter | Prisma 8 takes raw SQL in a query. Likely not needed there; prove it, then retire it with Prisma 7. |
| `prisma-ddl` | Wraps `db push` and `migrate` | **The template can probably drop it.** Prisma 8 declares extensions, checks, and partial and expression indexes in the schema itself. The template uses it for `pg_trgm` and for building indexes without locking the table; the second was not found in Prisma 8's docs or source, so settle that first. The library stays for Prisma 7 users, and for exclusion constraints, which Prisma 8 does not support. It refuses Prisma 8 by name until then. |
| `prisma-map` | The Prisma 7 client | Confirm whether anything still uses it beside `field-map`; retire it if not. |

`permissions`, `rules-builder`, `atlas` and `transitions` import nothing from Prisma.

**The template:**

1. **Client extensions** (`packages/db/src/client.ts`): `telemetryExtension`,
   `mutationLifeCycleExtension` and `softDeleteScopeExtension` all use `$extends`. This is the hard
   part: soft-delete scoping and the mutation hooks must hold for every query, and Prisma 8's
   middleware sees a statement, not a `findMany` with its arguments.
2. **Queries:** every `findMany({ where, include })`. About 275 files touch the client.
3. **Generated zod schemas:** `prisma-zod-generator` is a Prisma generator, and Prisma 8's schema has
   no generators.
4. **Scripts** in `packages/db/package.json`: `db:generate`, `db:push`, `db:migrate`, `db:deploy`,
   `db:verify`.
5. **Test databases and factories,** which build on the same client.

### Order

1. `field-map` reads a Prisma 8 contract.
2. A spike in a throwaway worktree: soft-delete scoping, one mutation hook, and one `toPrisma` rule on
   Prisma 8. It settles whether the template can move, before anything is ported.
3. The `json-rules` form, then `prisma-ddl`.
4. The template, route by route with 7 and 8 side by side.
5. Kingdom, by backport.

### Open

- Whether a middleware can apply soft delete to included rows. The spike answers it.
- Whether an ORM `where` takes a raw SQL condition. The docs show `fns.raw` in the SQL builder only.

Answered 2026-12-24, on 8.0.1 and PostgreSQL 18:

- **List columns work:** `String[]`, and `String[]?` for a list that can be null. Both get a check that
  refuses null items; `String?[]` allows them.
- **A partial `GIN` index and a trigram index work,** both declared in the schema.

## Tests

- `field-map`: one schema read through Prisma 7 and Prisma 8 gives the same map.
- `json-rules`: the suite that runs `check`, `toSql` and `toPrisma` on one database also runs on
  Prisma 8, and returns the same rows.
- The template spike: a soft-deleted row is never returned by a query, an include or a raw read that
  should be scoped, and a mutation hook runs once per write.

## Sources

- https://www.prisma.io/docs/orm/coming-from-prisma-orm-7
- https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental
- https://www.prisma.io/docs/orm/release-status
- https://github.com/prisma/orm/releases/tag/v8.0.1
- https://www.prisma.io/docs/orm/contract-authoring/psl-syntax#base-models-and-variants
- https://www.prisma.io/docs/orm/middleware/how-middleware-works
- https://www.prisma.io/docs/orm/middleware/built-in-cache
- https://www.prisma.io/docs/orm/contract-authoring/advanced-postgresql
- https://www.prisma.io/blog/prisma-orm-8-closes-330-most-requested-issues
- Release plan: `planning/decisions.md` and `planning/plan.md` at `196fa9e5` in https://github.com/prisma/orm
- Design records 173, 258, 259, 261, 269, 271, 289, 293 and 326 in https://github.com/prisma/orm
