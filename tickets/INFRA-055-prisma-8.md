# INFRA-055 — Prisma 8, in every library and the template

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Medium · **Related:** field-map, json-rules, prisma-ddl, prisma-raw-where, prisma-map

## Context

Aron, 2026-12-23: "let's get a ticket into the template for Prisma 8 support, I think: all the
libraries and the template itself."

Prisma 8.0.1 is out. It is a new library, not a version bump: a Prisma 7 app does not run on it
unchanged. Facts below are from Prisma's own guides and the 8.0.1 package, read 2026-12-23.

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

## Shape

Libraries first, each at its own level, keeping Prisma 7 until every app is off it. The template last.

| Library | What it reads from Prisma | Work |
|---|---|---|
| `field-map` | The Prisma 7 client's runtime data model, or a Prisma 6 or 7 schema's text | A reader over `contract.json`. First, since the others read its map. |
| `json-rules` | Writes the `where` objects `toPrisma` returns | A form for Prisma 8's chained queries, or `toSql` through its raw lane. **To decide with Aron.** |
| `prisma-raw-where` | Rewrites Prisma 7's SQL inside a driver adapter | Prisma 8 takes raw SQL in a query. Likely not needed there; prove it, then retire it with Prisma 7. |
| `prisma-ddl` | Wraps `db push` and `migrate` | Prisma 8 declares checks, and partial and expression indexes, in the schema itself. Compare feature by feature. What is left (exclusion constraints and building an index without locking were not found in its docs) decides whether it stays. It refuses Prisma 8 by name until then. |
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

- What Prisma 8 does with a list column (`String[]`), a list column that can be null, and a partial
  `GIN` index. Not checked.
- How long Prisma 7 gets fixes. Prisma's guides point to its release status page; not checked.

## Tests

- `field-map`: one schema read through Prisma 7 and Prisma 8 gives the same map.
- `json-rules`: the suite that runs `check`, `toSql` and `toPrisma` on one database also runs on
  Prisma 8, and returns the same rows.
- The template spike: a soft-deleted row is never returned by a query, an include or a raw read that
  should be scoped, and a mutation hook runs once per write.

## Sources

- https://www.prisma.io/docs/orm/coming-from-prisma-orm-7
- https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental
