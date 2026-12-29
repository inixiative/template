# Database

<!-- toc:start -->

## Contents

- [Local Setup](#local-setup)
- [Prisma](#prisma)
  - [Version](#version)
  - [Schema Location](#schema-location)
  - [Generator Output](#generator-output)
- [Scripts](#scripts)
  - [Schema Changes: Push Before Launch, Migrations After](#schema-changes-push-before-launch-migrations-after)
  - [Development Workflow](#development-workflow)
  - [Database Operations](#database-operations)
- [Seeding](#seeding)
  - [Prime Development Data](#prime-development-data)
  - [Seed Architecture](#seed-architecture)
  - [Adding Seed Data](#adding-seed-data)
  - [Seed Order (FK Constraints)](#seed-order-fk-constraints)
  - [Password Seeding](#password-seeding)
- [Schema Conventions](#schema-conventions)
  - [ID Fields (UUIDv7)](#id-fields-uuidv7)
  - [Foreign Keys](#foreign-keys)
  - [DateTime Fields](#datetime-fields)
  - [Enum Naming](#enum-naming)
  - [Trigram Search Indexes](#trigram-search-indexes)
  - [Managed DDL](#managed-ddl)
  - [Reference Data (Code, Not Rows)](#reference-data-code-not-rows)
- [Model Utilities](#model-utilities)
  - [PascalCase (ModelName)](#pascalcase-modelname)
  - [camelCase (AccessorName)](#camelcase-accessorname)
  - [Delegate Access](#delegate-access)
- [Delegate Typing](#delegate-typing)
  - [The Problem](#the-problem)
  - [Pass the Delegate (Type-Safe)](#pass-the-delegate-type-safe)
  - [Mutation Lifecycle Pattern](#mutation-lifecycle-pattern)
- [Client Methods](#client-methods)
- [Transactions](#transactions)
  - [Manual Transaction](#manual-transaction)
  - [After Commit Callbacks](#after-commit-callbacks)
  - [Collecting Work for One Commit](#collecting-work-for-one-commit)
  - [What Runs at Commit](#what-runs-at-commit)
  - [Finally Callbacks](#finally-callbacks)
  - [Redis Locks Held Until the Transaction Ends](#redis-locks-held-until-the-transaction-ends)
  - [Row Locks and Create-If-Missing](#row-locks-and-create-if-missing)
- [Query Building Utilities](#query-building-utilities)
  - [searchToPrismaWhere](#searchtoprismawhere)
  - [Soft-delete read scoping](#soft-delete-read-scoping)
  - [Soft-delete cascade: every child is classified](#soft-delete-cascade-every-child-is-classified)
  - [Path Notation Utilities](#path-notation-utilities)
- [False Polymorphism](#false-polymorphism)
  - [Special Owner Values (No FK)](#special-owner-values-no-fk)
  - [Ancestor Owner Columns](#ancestor-owner-columns)
  - [Back-Relations Over Shared Key Columns](#back-relations-over-shared-key-columns)
- [Entitlement](#entitlement)
  - [Tokens](#tokens)
  - [Inquiries and rule references](#inquiries-and-rule-references)
- [Registries](#registries)
  - [Parent Edges](#parent-edges)
- [Schema Reference](#schema-reference)

<!-- toc:end -->


---

## Local Setup

```bash
bun run local:db   # Start Postgres (and Redis) via Docker
bun run reset:db   # Full reset for every worktree: down → up → db:push → db:seed
```

Default: `postgres://postgres:postgres@localhost:5432/template`

See [DOCKER.md](DOCKER.md) for full Docker setup details.

---

## Prisma

### Version

Prisma 7 with native pg adapter (not the default libpq).

### Schema Location

Split schema in `packages/db/prisma/schema/`:

```
packages/db/prisma/
├── schema/           # One file per model
│   ├── user.prisma
│   ├── account.prisma
│   ├── authProvider.prisma
│   ├── organization.prisma
│   ├── organizationUser.prisma
│   ├── space.prisma
│   ├── spaceUser.prisma
│   ├── token.prisma
│   ├── webhookSubscription.prisma
│   ├── inquiry.prisma
│   ├── customer.prisma
│   └── ...
├── seed.ts           # Seed script
└── seeds/            # Seed data files
```

Beside `prisma/`, `packages/db/prisma.config.ts` is Prisma's config and `packages/db/prisma-ddl.config.ts` declares the managed DDL ([Managed DDL](#managed-ddl)).

**For model definitions and relationships:** See the schema files directly at `packages/db/prisma/schema/`. Each file is self-documenting with Prisma schema syntax.

### Generator Output

```
packages/db/src/generated/
├── client/           # Prisma client
├── prismaMap.gen.ts  # The field map, with literal types (`field-map generate`, @inixiative/field-map)
└── zod/              # Zod schemas (prisma-zod-generator)
```

---

## Scripts

Run from repo root or `packages/db`:

| Script | Command | Purpose |
|--------|---------|---------|
| Generate | `bun run db:generate` | Generate Prisma client + Zod schemas |
| Push | `bun run db:push` | Push schema to DB, no migration (`db:push:dev` = worktree-aware local + test push) |
| Reset | `bun run db:reset:local` | Empty this checkout's local database and replay the migrations; other worktrees keep theirs. Repo root only |
| Migrate | `bun run db:migrate` | Create a migration file (`prisma migrate dev`) — after launch |
| Deploy | `bun run db:deploy` | Apply migrations (`prisma migrate deploy`) — after launch |
| Baseline | `bun run db:baseline` | Create `prisma/migrations/0_init` from the schema; the Launch step runs it |
| Studio | `bun run db:studio` | Open Prisma Studio GUI |
| Seed | `bun run db:seed` | Run seed script |

### Schema Changes: Push Before Launch, Migrations After

The cut-over is `launched` in `project.config.ts`, flipped by the init script's Launch step. **Before launch a deployed database is disposable:** schema reaches it by `prisma db push --accept-data-loss`, which drops whatever no longer fits. **After launch nothing may clobber a database:** schema reaches it only through committed migrations, applied by `prisma migrate deploy`, and the push paths close.

| | Pre-launch (`launched: false`, the default) | Launched |
|---|---|---|
| Release step (`scripts/db/release.sh`) | `prisma db push --accept-data-loss`, then the non-prime seed | `prisma migrate deploy`, then the non-prime seed |
| Changing the schema | edit `prisma/schema/`, `bun run db:generate && bun run db:push` (`db:push:dev` in a worktree) | `bun run db:migrate` creates a migration under `packages/db/prisma/migrations/`; review and commit it |
| `setup.sh` | pushes and seeds the local database | skips push and seed |
| Migration files | none | start at `0_init`, created by Launch |

`scripts/checkLaunched.ts` reads the flag for the shell scripts. Guards that hold either way: `db:push:force` refuses outside `test`/`local`, and both it and `push-dev.sh` push through `scripts/db/push-local.sh`, which refuses a non-local `DATABASE_URL`. Those databases are throwaway per-worktree Docker containers, so `push-local.sh` carries the owner's consent for Prisma's AI-agent guard and agents can run the tests; `release.sh` never does.

**What Launch does** (init → Launch, [#197](https://github.com/inixiative/template/pull/197)): `bun run db:baseline` writes `prisma/migrations/0_init` as the diff from an empty database to `prisma/schema` (once) with the managed DDL, and saves that DDL beside it; for prod, and staging when enabled, it checks the deployed database matches `prisma/schema` and otherwise blocks launch ("deploy the current schema there, then launch"); it records `0_init` as applied on each (`prisma migrate resolve --applied 0_init`); then it sets `launched = true`. Commit `prisma/migrations` and `project.config.ts` together.

**Not built:** nothing invokes `scripts/db/release.sh`. The Railway services the init creates run only `db:generate` at build and start the API/worker, and `scripts/deployment/deploy.sh` is a stub. Until a deploy hook runs it, the release step is run by hand against the target database.

### Development Workflow

```bash
# After schema changes
bun run db:generate   # Regenerate client
bun run db:push       # Pre-launch: push to the local DB (in a worktree: bun run db:push:dev)
bun run db:migrate    # Launched: create a migration, review it, commit it
```

### Database Operations

```bash
bun run db:dump                 # Export database to file
bun run db:restore              # Import from file
bun run db:clone                # Clone remote DB to local (auto-truncates webhooks)
bun run db:truncate:webhooks    # Clear webhook subscriptions (local/test only)
```

**Note:** `db:clone` automatically truncates webhook subscriptions after restore to prevent production webhooks from firing in local environment.

---

## Seeding

### Prime Development Data

The template includes a **prime seed** - foundational development data with pre-configured users, org, space, and tokens.

**Usage:**

```bash
# Seed without prime data (production-safe data only)
bun run db:seed

# Include prime development data
bun run db:seed --prime

# Seed specific table
bun run db:seed --prime user
```

**Prime includes:**
- 3 Users with hashed passwords (password: `asd123!`)
  - `super@inixiative.com` - Platform superadmin
  - `owner@inixiative.com` - Org/space owner
  - `customer@inixiative.com` - Org/space member
- 1 Organization (Acme Corporation)
- 1 Space (Main Space)
- 3 API Tokens:
  - `local_user_owner_personal` - Personal token (User scope)
  - `local_orgUser_acme_main` - Organization token (Org scope)
  - `local_spaceUser_acme_main` - Space token (Space scope)

**Production behavior:**
- Prime data automatically skipped in `NODE_ENV=production`
- `bun run db:seed` automatically sets `NODE_ENV=development` for local use
- Only production-safe seed data is applied in production

### Seed Architecture

**Location:** `packages/db/prisma/seeds/`

```typescript
// Each seed file exports a SeedFile
export const userSeeds: SeedFile = {
  model: 'user',                                    // Prisma model name
  updateOmitFields: ['createdAt'],                  // Don't overwrite these on update
  createOnly: false,                                // Optional: only create, never update
  records: [
    {
      id: '01936d42-8c4a-7000-8000-000000000001',  // Required: valid UUIDv7 for upsert
      email: 'user@example.com',
      prime: true,                                  // Prime flag: only seed with --prime
      // ... other fields
    },
  ],
};
```

**Features:**
- **ID-based upsert** - Always upserts by `id` field (create or update)
- **Concurrent processing** - Uses `runAllWithConcurrencyLimit` with concurrency: 10
- **UUIDv7 validation** - Validates all IDs are valid UUIDv7 format
- **UUID uniqueness check** - Ensures no duplicate IDs across all seed files
- **FK-safe ordering** - Tables seeded sequentially, records concurrently
- **Prime flag** - Mark records as prime (dev-only, requires `--prime`)

### Adding Seed Data

1. **Create seed file** in `packages/db/prisma/seeds/`
2. **Define records** with unique UUIDv7 `id` fields
3. **Add to index** in correct FK order
4. **Mark prime data** with `prime: true`

**Important:** All `id` fields must be valid UUIDv7 format. The seed script validates version 7 specifically to ensure time-sortability and consistency.

**Example:**

```typescript
// packages/db/prisma/seeds/product.seed.ts
import type { SeedFile } from '../seed';

export const productSeeds: SeedFile = {
  model: 'product',
  updateOmitFields: ['createdAt'],
  records: [
    {
      id: '01936d42-8c4a-7000-8000-000000000101',
      name: 'Widget',
      price: 9.99,
      // No prime flag = always seed (production-safe)
    },
    {
      id: '01936d42-8c4a-7000-8000-000000000102',
      name: 'Test Product',
      price: 0.01,
      prime: true,  // Only seed with --prime flag
    },
  ],
};

// packages/db/prisma/seeds/index.ts
import { productSeeds } from './product.seed';

const seeds = [
  // ... other seeds
  productSeeds,  // Add in FK-safe order
];
```

### Seed Order (FK Constraints)

Seeds run **sequentially by table** (respects FK constraints), **concurrently by record** (performance):

```typescript
const seeds = [
  userSeeds,              // 1. Users (no dependencies)
  contactSeeds,           // 2. Contacts (→ users)
  accountSeeds,           // 3. Accounts + passwords (→ users)
  organizationSeeds,      // 4. Organizations (no dependencies)
  organizationUserSeeds,  // 5. Org memberships (→ users, orgs)
  spaceSeeds,             // 6. Spaces (→ orgs)
  spaceUserSeeds,         // 7. Space memberships (→ users, spaces)
  tokenSeeds,             // 8. Tokens (→ users, orgs, spaces)
  cronJobSeeds,           // 9. Cron jobs
  emailComponentSeeds,    // 10. Email components
  emailTemplateSeeds,     // 11. Email templates (references components by slug, not FK)
];
```

### Password Seeding

Prime users sign in with `asd123!`. better-auth checks two things on an email login, so both have to match what it writes itself: the password hash comes from its own `hashPassword`, and a credential account's `accountId` is its user's id.

```typescript
// packages/db/prisma/seeds/account.seed.ts
import { hashPassword } from 'better-auth/crypto';

export const PRIME_USER_PASSWORD = 'asd123!';
const HASHED_PASSWORD = await hashPassword(PRIME_USER_PASSWORD);

export const accountSeeds: SeedFile = {
  model: 'account',
  updateOmitFields: ['createdAt'],
  records: [
    {
      id: '01936d42-8c4a-7000-8000-000000000011',
      userId: '01936d42-8c4a-7000-8000-000000000001',
      accountId: '01936d42-8c4a-7000-8000-000000000001',
      providerId: 'credential',
      password: HASHED_PASSWORD,
      prime: true,
    },
  ],
};
```

---

## Schema Conventions

### ID Fields (UUIDv7)

```prisma
id String @id @default(dbgenerated("uuidv7()")) @db.VarChar(36)
```

UUIDv7 provides time-sortable IDs.

### Foreign Keys

```prisma
userId String @db.VarChar(36)
```

Always `@db.VarChar(36)` on FK fields.

A row keyed to a space or a space member reaches it through a composite key that carries the organization: `Space` by `(organizationId, spaceId)` → `(organizationId, id)`, `SpaceUser` by `(organizationId, spaceId, userId)`, `OrganizationUser` by `(organizationId, userId)`. The organization is part of the row's tenancy, so a space transfer re-keys all of it in one statement by `ON UPDATE CASCADE` (INQUIRIES.md, *Transferring a space*). `packages/db/src/registries/spaceFkColumns.test.ts` fails when a Space- or SpaceUser-owned model carries the org outside such a key.

### DateTime Fields

```prisma
createdAt DateTime @default(now())
updatedAt DateTime @updatedAt
```

### Enum Naming

| Suffix | Values | Example |
|--------|--------|---------|
| `FooModel` | Model names (PascalCase) | `User`, `Organization` |
| `FooType` | Types (camelCase) | `memberInvitation` |
| `FooStatus/Role/Action` | Other (camelCase) | `draft`, `admin` |

```prisma
enum WebhookOwnerModel {
  User
  Organization
}

enum InquiryType {
  memberInvitation
  memberApplication
}
```

### Trigram Search Indexes

A searchable String column (one the route's filter lens lets callers filter) that has a PostgreSQL trigram GIN index (`pg_trgm`, operator class `gin_trgm_ops`) accepts the `fuzzy` search operator, and its case-insensitive `contains` (`ILIKE '%…%'`) can use the index instead of scanning the table. Declare the index on the model:

```prisma
@@index([name(ops: raw("gin_trgm_ops"))], type: Gin, map: "User_name_trgm_idx")
```

There is no list to keep beside the schema: field-map records each index's `type` and each column's `ops` in `prismaMap`, and `hasTrigramIndex(model, field)` (`packages/db/src/utils/hasTrigramIndex.ts`) reads them. `fieldFilterCapability(model, name, field)` (`apps/api/src/lib/prisma/fieldFilterCapability.ts`) adds `fuzzy` for such a column, so the where-builder and the OpenAPI filter (`FuzzyStringFilter`, `FuzzyStringNullableFilter`) follow the same answer. The `db:verify` test in `packages/db/src/test/trigramIndexes.test.ts` proves the database holds the declared indexes.

`packages/db/src/client.ts` configures the client via `withRawWhere` from `@inixiative/prisma-raw-where`, and `fuzzyFieldFilter` (`packages/db/src/utils/fuzzyFieldFilter.ts`) compiles `fuzzy` into Postgres's word similarity (`<%`) on a column with a trigram index. `cursorPaginate` fingerprints raw-where leaves via `fingerprintRawWhereLeaves` before computing `stableHash`, keeping cursor validation deterministic without weakening per-call ephemeral wire capabilities.

Always specify an explicit `map: "<Model>_<column>_trgm_idx"` so a trigram GIN index never collides with a B-tree `@@index([column])` on the same column.

**Limits, and where to go next**

- **One fuzzy filter per request, of at most 50 characters** (`MAX_FUZZY_FILTERS`, `MAX_FUZZY_TERM_LENGTH`). Each filter scores every row the index cannot rule out: on 200,000 rows one 50-character filter took 10 ms and ten 100-character filters took 3.1 s.
- **Fuzzy matching is per column.** `search=` stays `contains` across the row and its to-one relations. Making it fuzzy would score every searchable column for each term, which is the expensive case above.
- **The cut-off is Postgres's default** (0.6); nothing sets it. It is strict: swapped letters and short names miss ("Micheal" does not find "Michael"). Tuning it is a ticket: `tickets/DB-008-tune-trigram-thresholds.md`.
- **Typo-tolerant search across many columns or models** scales as one denormalized search table, not as trigram checks spread over many columns: a row per searchable record with a weighted full-text vector and trigram-indexed key columns (title, name), kept in step on write, searched once and ranked. Past that, a hosted search service (keyword plus semantic).
- **A small, cached set of values** (a field's distinct values, say) can be fuzzy-matched in application code by edit distance, with no database query at all.

### Managed DDL

PostgreSQL extensions, check constraints, expression indexes and exclusion constraints live in `packages/db/prisma-ddl.config.ts`, beside `prisma.config.ts`. [`@inixiative/prisma-ddl`](https://github.com/inixiative/prisma-ddl) manages them, and its `prisma-ddl` command runs Prisma's own commands with them. Template only calls the command:

| Script (`packages/db`) | Command | What prisma-ddl adds to Prisma's |
|---|---|---|
| `db:push` | `prisma-ddl db push` | Creates the database if missing and installs the extensions first; afterwards syncs the managed objects and verifies them. |
| `db:migrate` | `prisma-ddl migrate dev` | Adds the managed DDL that changed to the new migration and saves the change as `ddl.change.json` beside it, then stops so you can read it. Run it again to apply. |
| `db:deploy` | `prisma-ddl migrate deploy` | On a database that already has migrations, builds new indexes on existing tables `CONCURRENTLY` first (`prismaDdl.concurrentIndexes` is on in the config); verifies after. |
| `db:verify` | `prisma-ddl migrate diff --from-config-datasource --to-schema prisma/schema --exit-code` | Exits 2 when the database differs from the schema or from the managed DDL. Launch runs it on each deployed database. |
| `db:baseline` | `prisma-ddl migrate diff --from-empty --to-schema prisma/schema --script -o …/0_init/migration.sql` | Launch's baseline, with its own rules around it: only before any migration, and refused when `0_init` was written for an older schema. |

Each takes Prisma's flags; the [prisma-ddl README](https://github.com/inixiative/prisma-ddl#commands) has the details. Every other Prisma command (`generate`, `studio`, `migrate resolve`) runs as `prisma`. `namespace` and `schema` in the config cannot change after launch.

**Merged branches.** Branches that changed different objects need no repair. When both touched the same object, check the merged migrations: delete a duplicate add, and if a deployed database got the older change last, write a migration that restores the one you want.

**When `db:migrate` stops with an error:**

| Cause | Fix |
|---|---|
| The object is already there from `db push` | Empty this checkout's local database and replay the migrations: `bun run db:reset:local`, which refuses a database that is not local. Not `reset:db`: it recreates the containers every worktree shares, which deletes their databases too, and pushes again. |
| Existing rows break a new check, or a Prisma change such as a new required column | Delete the migration it wrote, fix the schema or the rows, and empty the local database the same way. |

### Reference Data (Code, Not Rows)

Countries, currencies, languages and time zones are constants in `@template/shared/reference` (`packages/shared/src/reference/`), never tables or seed rows.

| Problem | Use | Read | Signs you're bypassing it |
|---|---|---|---|
| A list of countries, currencies, languages or time zones: "a country dropdown", "how many decimals does this currency have", "the dialing code for this country" | **COUNTRIES**, **CURRENCIES**, **LANGUAGES**, **TIMEZONE_IDS** · primitive `packages/shared/src/reference/index.ts` — each has its code type and Zod schema (`CountryCodeSchema`, `CurrencyCodeSchema`, `LanguageCodeSchema`, `TimezoneIdSchema`), a guard (`isCountryCode`, …) and lookups: `countryByCode`, `callingCodeFor`, `countryNameFor`, `currencyByCode`, `decimalsFor`, `symbolFor`, `languageByCode`, `currentOffsetMinutes` | this section | a `Country` or `Currency` model or seed file; a hand-typed list of ISO codes; an npm country/currency package |

---

## Model Utilities

Two parallel utility sets from `@template/db`:

### PascalCase (ModelName)

```typescript
ModelNames       // { User: 'User', Organization: 'Organization', ... }
modelNames       // ['User', 'Organization', ...]
isModelName      // Type guard
toModelName      // 'user' → 'User'
```

### camelCase (AccessorName)

```typescript
AccessorNames    // { user: 'user', organization: 'organization', ... }
accessorNames    // ['user', 'organization', ...]
isAccessorName   // Type guard
toAccessor       // 'User' → 'user'
```

`nestIncludedRelations(model, input)` from `@template/db/utils/nestIncludedRelations` accepts a record or an array for a registered `PolymorphicModel` such as `Inquiry`, `Token` or `Integration`. It returns the same shape synchronously. For each record, it uses `relationsOfModel` to match included to-one rows by target model and every foreign-key column. The map always pairs referenced columns with local columns. Each polymorphic side uses only its own includes, even when two sides name the same row. Relations outside a registered side stay separate. It preserves explicit nulls and leaves to-many relations alone. For example, a token with `integration`, `space` and `organization` included can also follow `integration.space.organization` when the keys match.

### Delegate Access

See [Delegate Typing](#delegate-typing) for comprehensive type-safe patterns.

---

## Delegate Typing

Dynamic delegate access in Prisma has TypeScript limitations. This section documents the patterns and when to use each.

### The Problem

When accessing delegates dynamically, TypeScript sees a union of ALL delegate types:

```typescript
function find(model: ModelName) {
  // db[toAccessor(model)] → union of ALL delegates
  // Each has different arg types → "signatures not compatible" error
  db[toAccessor(model)].findMany({ where: { email: 'x' } }); // ❌ TS error
}
```

**Root cause**: Even with generics like `<M extends ModelName>`, TypeScript can't narrow `db[accessor]` because the accessor is computed at runtime.

**References**:
- [prisma/prisma#6980](https://github.com/prisma/prisma/issues/6980) - Generic model access
- [prisma/prisma#18322](https://github.com/prisma/prisma/discussions/18322) - TypeMap limitations
- [bursteways.tech](https://bursteways.tech/posts/fixing-prisma-createmany-typescript-error/) - Infer pattern

### Pass the Delegate (Type-Safe)

Pass the delegate directly and TypeScript infers the exact type:

```typescript
import { Prisma } from '@template/db';

// Generic function - T is inferred from the delegate passed
function findMany<T extends { findMany: Function }>(
  delegate: T,
  args: Prisma.Args<T, 'findMany'>
): Promise<Prisma.Result<T, typeof args, 'findMany'>> {
  return delegate.findMany(args);
}

// Usage - full type safety!
const users = await findMany(db.user, { where: { email: 'test@example.com' } });
//    ^? User[]

const orgs = await findMany(db.organization, { where: { name: 'Acme' } });
//    ^? Organization[]
```

**Why it works**: When you pass `db.user` directly, TypeScript knows its exact type. No union, no ambiguity.

**Use when**:
- Caller knows which model at the call site
- You want full autocomplete on args and result
- Extensions that wrap Prisma operations

### Mutation Lifecycle Pattern

The `mutationLifeCycle` extension receives `{ model, args, query }` from Prisma. The `query` function is already typed correctly - just call it:

```typescript
async create({ model, operation, args, query }) {
  // query is typed - Prisma handles this internally
  const result = await query(args);  // ✓ Type-safe
  return result;
}
```

For type-safe access via a concrete delegate, use the `query` helper:

```typescript
import { db, query } from '@template/db';

const previous = await query.findUnique(db.user, { where: { id } });
// fully typed from the delegate
```

(Inside the lifecycle extension the prior record is fetched by model name via an internal runtime delegate, and hooks receive it as `previous` automatically.)

---

## Client Methods

Keep application code and fixtures on `db`. Use `db.txn()` for a transaction and `db.findForUpdate()` for row locks. A fixture created through `db.raw` bypasses audit, hooks and test tracking. The first tracked write can then clear it.

Raw SQL on the scoped client still bypasses model hooks. The ordered-list primitive uses `$queryRaw` to shift positions and handles cache invalidation itself (see [Ordered List](HOOKS.md#ordered-list)). Outside the client implementation, every other raw operation needs an explicit reason in [the CI exemptions](../../scripts/ci/no-raw-transaction/exempt.txt), including tests. Prefer the ordinary write that reaches the state being tested.

```typescript
import { db } from '@template/db';

db.user.findMany()      // Uses txn if active, else raw
db.scope(id, fn)        // Create AsyncLocalStorage context
db.txn(fn)              // Start transaction
db.onCommit(fns)        // Queue callbacks for after commit
db.onCommitCollect(key, item, flush) // Gather items under a key; flush(items) runs once after commit
db.onFinally(fns)       // Queue callbacks for when the txn ends, commit or rollback
db.findForUpdate(model, where, opts?) // SELECT ... ORDER BY "id" ASC FOR NO KEY UPDATE; { upserting: true } fences a missing row
db.withLock(lockOptions, fn, acquireOptions?) // Redis lock: held until txn settles inside db.txn(), else released when fn returns
db.withLockUntilSettled(lockOptions, fn, acquireOptions?) // Redis lock held until the txn ends (requires db.txn())
db.cacheOverlay()       // The open transaction's cache overlay, or null outside one
db.currentScopeId()         // Get current scope ID
db.isInTxn()            // Check if in transaction
```

---

## Transactions

Bare hooked mutations (`create`, `createManyAndReturn`, `update`, `updateManyAndReturn`, `upsert`, `delete`, `deleteMany` on models with registered hooks) are auto-wrapped in `db.txn()` by the `db` proxy; models without hooks run directly without opening a transaction.

### Manual Transaction

```typescript
await db.txn(async () => {
  await db.user.create({ ... });
  await db.token.create({ ... });
});
```

### After Commit Callbacks

```typescript
db.onCommit(async () => {
  // Runs after transaction commits
  await sendEmail();
});
```

### Collecting Work for One Commit

```typescript
db.onCommitCollect('recomputeTotals', orderId, (orderIds) =>
  enqueueJob('recomputeTotals', { orderIds }),
);
```

Every call with the same key inside one transaction adds its item to one list, and `flush` runs once with
that list after commit, as an `onCommit` batch (the first call's `flush` is the one that runs, so one key
belongs to one caller). Use it in code that runs inside the transaction, such as a DB hook, when each
write would otherwise schedule its own job: the transaction then schedules one job for the whole list.
App-event callbacks run after commit, outside the transaction, so they cannot collect this way. A nested
`db.txn` collects into the outer one, a rollback flushes nothing, and calling it outside a transaction
throws.

### What Runs at Commit

The outermost `db.txn` runs its end-of-transaction work in this order:

1. Prisma commits or rolls back the transaction.
2. On commit, the cache keys the transaction wrote are cleared in one Lua call for the group (see
   [REDIS.md § fetchThroughCache() inside a transaction](./REDIS.md#fetchthroughcache-inside-a-transaction)). A failure is
   kept, not thrown yet.
3. The transaction is marked settled and its finally queue drains, commit or rollback. This releases
   every lock held until the transaction settles.
4. On commit, the values the transaction only read are published the same way, in one call. A
   failure counts `cache.publish.failed` for each key in the call and is not thrown.
5. The `db.onCommit` batches run in order.
6. `db.txn` throws if a batch or a step-2 clear failed (one error, or an `AggregateError` with the
   batch failure first); otherwise it returns `fn`'s result. The commit has landed either way.

### Finally Callbacks

`db.onFinally(fns)` queues callbacks that run when the transaction ends, whether it commits or rolls
back. They drain after the database transaction has settled (never before the commit lands) and
before the `onCommit` callbacks, without waiting for them. Every callback runs even if one throws;
failures are logged and never replace the transaction's own result or error. Like `onCommit`, it
throws outside `db.txn()`, and a nested `db.txn()` registers on the outermost transaction.

### Redis Locks Held Until the Transaction Ends

A lock taken inside a transaction must outlive the code that took it: the writes made under it are
invisible to everyone else until the commit, so releasing when `fn` returns lets the next holder read
the state before them. `db.withLockUntilSettled(lockOptions, fn, acquireOptions?)` takes a `makeLock`
lock (same options; `acquireOptions` is `{ waitMs, pollMs, onTimeout }`), runs `fn`, and releases the
lock on the transaction's finally queue (the one `db.onFinally` feeds) once the transaction settles,
commit or rollback. The release is queued before the wait starts, so an acquisition that finishes
after the transaction ended is still released, and that late holder throws instead of running `fn`
outside the transaction. A transaction counts as settled from the moment `db.txn`'s callback returns
or throws (`isTransactionOpen`), so a take that starts after that throws at once. It throws outside
`db.txn()`.

- **One acquisition per transaction.** A second take of a key the transaction holds, or is still
  waiting for, joins it instead of waiting on itself: a nested `db.txn()`, later rounds of a
  `transactionAll` batch, parallel sub-requests of one round.
- **Holders inside the transaction still run one at a time**, in call order (a per-key
  `makeSerializedQueue` on the transaction), so parallel branches each see what the one before
  wrote. A take from inside a holder's own `fn` runs straight through. A holder whose turn comes
  after the transaction settled throws instead of running `fn`, so its writes cannot escape the
  rolled-back transaction and the released lock. The queue wait has no
  deadline (`waitMs` bounds only the Redis wait), so a holder must not await a sibling holder of the
  same key, and a transaction taking several keys takes them in one fixed order everywhere.
- **Timeouts.** A wait past `waitMs` throws `onTimeout()` (or `transaction lock <key> is held by
  another holder`) and the transaction rolls back. Keep `waitMs` under the transaction's own timeout. The lease is
  heartbeat-renewed, so a long transaction keeps it.

Callers that may run inside or outside a transaction use `db.withLock(lockOptions, fn, acquireOptions?)`,
which delegates to `withLockUntilSettled` inside `db.txn()` and otherwise acquires/releases a plain
`makeLock` around `fn` (`withOwnerLock` and `confirmFileVersion` both use it). Upserting
`findForUpdate` holds its keys the same way, through `holdLockSetUntilSettled`: one lock set over
the keys the transaction does not hold yet, every key registered against that one acquisition and
released once when the transaction settles. The keys are the ones `withLockUntilSettled` computes,
so either one joins a key the other already holds in the same transaction.

A lock set is `makeLock({ service, identifiers: [...] })`: one token, one heartbeat and one release
over `lock:<service>:<identifier>` per identifier, deduplicated and sorted, so a set and a
single-identifier lock contend on the same key and two sets take their shared keys in the same
order. Each step is one Lua call over the whole set (`fencedSetPrefix` per poll, `fencedRefreshAll`
per beat, `fencedDeleteAll` to release), so the cost does not grow with the number of keys. It
acquires key by key: each poll keeps the run of free keys it won and waits only on the next, so it
never needs every key free at once. `acquire()` answers true only once every key is held, and one
that ends false, by timeout or error, gives back the keys it won. A key lost while held is dropped
from the heartbeat, the rest stay renewed, and `release()` reports `notHeld`. `verify()` answers
from Redis on every call (true only while every key holds this lock's token); only `release()`
turns it locally false.

### Row Locks and Create-If-Missing

`db.findForUpdate(model, where)` runs `SELECT * ... ORDER BY "id" ASC FOR NO KEY UPDATE` inside `db.txn()` (`changesKey: true` takes `FOR UPDATE`; see [CONCURRENCY.md § Row Locks](./CONCURRENCY.md#row-locks-dbfindforupdate)). A row that does
not exist yet locks nothing, so find-then-create races: two callers both see nothing and both
insert. Never answer that by catching the unique violation. When a plain unique holds the key, the write is an `upsert`: Prisma runs it as one `INSERT ... ON CONFLICT` when its `where` is that unique alone and `create` repeats the key's values (on a soft-delete model that means inside `db.withDeleted`, since the scope adds `deletedAt` to the `where`). When no unique holds the key, or the write branches on what it finds, fence the key:

```typescript
await db.txn(async () => {
  const [existing] = await db.findForUpdate('User', { email }, { upserting: true });
  return existing ?? db.user.create({ data: { email, name } });
});
```

On soft-delete models, `findForUpdate` locks matching rows before filtering them so it waits for an in-flight restore. Only `db.withDeleted` lets it return deleted rows, even with an exact deletion timestamp in the predicate. Use `null` for SQL `IS NULL`. An undefined lock predicate is an error. The `upserting` fence is keyed on the `where` alone.

`upserting: true` takes a Redis lock (`makeLock`, service `find-for-update`, keyed on the model
plus the where entries sorted by key, hashed) **before** the `SELECT`, and holds it until the
transaction ends, the same way `db.withLockUntilSettled` does. The where must be scalar
equalities (no arrays, operator objects, `null` or `undefined`), except that one field may list
values as `{ in: [...] }`, fencing each value under the key a single-row fence on it takes. The
whole call is one lock set and one wait over the keys the transaction does not hold yet; an empty
list takes no lock and returns `[]`. A caller that cannot get every key waits up to
`waitMs` (default 3000ms, well inside the client's 30s transaction timeout, polling every 25ms), gives
back the keys it won and throws `FindForUpdateLockTimeoutError`, rolling its transaction back. The
error carries `model`, `waitMs` and `identifier` (`Model:hash`, or `Model:hash (+N)` for a batch,
naming the first pending key and the count of the rest); the API answers it with a 409, *Another
request is writing this record; please retry*. Fencing the same key twice in one transaction does
not wait on itself. Keys taken by separate `findForUpdate` calls in one transaction are separate
lock sets, ordered by call order, so writers that fence several keys fence them in one fixed order. The `no-unique-violation-catches` CI rule fails a change that
adds a `P2002` or `isUniqueConstraintError` catch to a file.

---

## Query Building Utilities

Prefer complete rows when reading data. Use `include: { organization: true }` when the relation belongs in the result. Omit the relation when it does not. Reserve Prisma `select` for reads with a concrete need for a projection. Keep credentials and other private fields out of responses.

Located in `apps/api/src/lib/prisma/`.

### searchToPrismaWhere

`searchToPrismaWhere` (`apps/api/src/lib/prisma/searchToPrismaWhere.ts`) turns a list request's search into one Prisma `where`: the simple search (`?search=`) and the advanced search (`?searchFields[name][contains]=x`). `paginate()` calls it for every list route; a controller never needs to. It takes a lens and plain values, not the request.

```typescript
searchToPrismaWhere({
  filterLens: { parent: lensFor('User'), root: { picks: ['name', 'email'] } },
  search: 'phil smith',
  searchFields: { email: { endsWith: '@acme.com' } },
});
// { AND: [
//   { OR: [{ email: { contains: 'phil', mode: 'insensitive' } }, { name: { contains: 'phil', … } }] },
//   { OR: [{ email: { contains: 'smith', mode: 'insensitive' } }, { name: { contains: 'smith', … } }] },
//   { email: { endsWith: '@acme.com' } },
// ] }
```

There are two kinds of search, each with its own folder in `searchToPrismaWhere/`:

- **Simple search** (`?search=phil smith`): look for each word in every text field the lens shows on the row and its to-one relations, never in an id.
- **Advanced search** (`?searchFields[name][contains]=phil`): ask for this operator on this field.

Three words name the pieces:

| Word | Means | Example |
|---|---|---|
| query | What the request sent, unchecked. A bracket query holds combinator, relation and field queries. | `{ name: { contains: 'phil' } }` |
| operators | What is asked of one field. Bracket operators come from the request; Prisma operators are checked and converted. | `{ contains: 'phil' }` |
| where | A condition on the whole record, keyed by field. A list of wheres is ANDed. | `{ name: { contains: 'phil' } }` |

A function named "something to Prisma something" (`bracketOperatorsToPrismaOperators`) takes a piece of the request and returns the matching piece of Prisma. `PrismaOperators` and `PrismaWhere` are types.

`simpleSearch/`:

| Step | Job |
|---|---|
| `searchTextToPrismaWheres` | One where per word: the word must appear in a text field of the row or of a to-one relation. A value its source labels is skipped; the label is a field of its own. |
| `searchWordToPrismaOperators` | How one field is searched for a word: `contains`, `has` or `string_contains`. |

`advancedSearch/`:

| Step | Job |
|---|---|
| `bracketQueryToPrismaWheres` | Walks the query name by name. A name is `AND`/`OR`, a relation, or a field. |
| `combinatorQueryToBracketQueries` | `AND`/`OR`: its numbered groups, each a bracket query of its own. |
| `validateSearchableField` | Looks a relation or field up in the lens, once: whether the lens shows it, its type, and its allowed enum values. A superadmin may name any field in the schema. |
| `relationQueryToPrismaWhere` | A relation: `some`, `every`, `none`, `is`, `isNot`, or the related record's fields directly. |
| `fieldQueryToPrismaWheres` | A field. `name=x` is short for the field's default operator. |
| `bracketOperatorsToPrismaOperators` | Checks each operator against `fieldFilterCapability` and converts its value. `bracketJsonOperatorsToPrismaOperators` does it for a Json field. |
| `prismaOperatorsToWheresPrismaAccepts` | Puts the operators under the field's name, rewriting the three shapes Prisma refuses (below). |

One operator's value:

| Step | Job |
|---|---|
| `coerceValueForField` | URL text to the field's type (`coerceValueToScalarType`), or a check that the enum allows it. |
| `escapeLikePatternIfOperatorUsesLike` | Makes `%`, `_` and `\` match only themselves. |
| `bracketFieldReferenceToPrismaFieldReference` | `[@]`: another field on the same record. |
| `fuzzyTermToRawWhereLeaf` | `fuzzy`, which Prisma has no operator for: a `@inixiative/prisma-raw-where` leaf. A fuzzy term is matched whole, so it may hold several words. |

What Prisma refuses in one object, and what is sent instead:

| Asked for | Sent |
|---|---|
| `fuzzy` beside another operator | `[{ name: <raw where leaf> }, { name: { startsWith: 'A' } }]` |
| a NULL inside `in` | `{ OR: [{ name: { in: ['a'] } }, { name: null }] }` |
| two operators on a list field | `[{ tags: { has: 'a' } }, { tags: { hasSome: ['b', 'c'] } }]` |

- Every mistake in the request is a 400.
- `orNullFields` lists fields where an advanced search also lets NULL through (an inquiry that never expires passes `expiresAt[gte]`).
- The lens's own `where` clauses are not applied here: `applyFilterLensWheresToPrismaWhere` adds them to the finished query.

### Soft-delete read scoping

A Prisma client extension (`packages/db/src/extensions/softDeleteScopeExtension.ts`) auto-injects `deletedAt: null` into every read (`findMany`/`findFirst`/`findUnique`/`count`/`aggregate`/`groupBy`) and every write `where` (`update`/`delete`/`upsert`), plus nested `include`/`select` trees, for any model that has a `deletedAt` column. You do **not** hand-write `deletedAt: null` — forgetting it can no longer leak soft-deleted rows.

**Only `db.withDeleted(fn)` includes deleted rows.** A `where` clause narrows the visible rows. A deletion timestamp, an empty filter or a `deletedAt` inside an `OR` cannot expand visibility. Inside `withDeleted`, use `db.withoutDeleted(fn)` for a query that must exclude deleted rows. The previous scope returns when the callback finishes.

`validateSuperadmin` uses `db.withDeleted` for the admin router. On an ordinary route the same person sees only rows that have not been deleted. A route that declares `includeDeleted` can opt in when its caller also asks for it. Tests of admin visibility mount `adminRouter` so they run the same middleware.

The extension is the only soft-delete scoping layer for Prisma reads (`db.findForUpdate`, raw SQL, applies the same rule itself) — no middleware, `paginate` or lens code adds `deletedAt: null` by hand. It covers the root `where` (including relation filters like `some`/`every`/`is`), nested `include`/`select` trees (every to-many level and every optional to-one level, so a soft-deleted row under an optional relation reads as `null`; a required to-one takes no `where` in Prisma and is the one level left unscoped), `_count` relation counts, `count`/`aggregate`/`groupBy` (the lens count plans). Its engine (`notDeletedWhere` / `notDeletedIncludes`, `packages/db/src/extensions/softDeleteScope.ts`) lives beside it in `packages/db`. It is not a mutation-lifecycle hook and needs no registration: the client composes it (`client.ts`, `.$extends(softDeleteScopeExtension())`), so every process and every test sees what production sees. A test that inspects a tombstone wraps the read in `db.withDeleted`.

`create` and `createManyAndReturn` have no root `where`. Their included relations still use the same read scope. A deleted optional relation comes back as `null` and its foreign key stays on the new row.

The same rule applies to writes. An ordinary upsert cannot update a deleted row. If a plain unique key still identifies that row, restore it inside `db.withDeleted` with `update: { deletedAt: null }`. A partial unique key that excludes deleted rows (such as a project name) permits a new row instead.

`revive` opens the transaction in the caller's scope, then runs the restore inside `db.withDeleted`. Hooks inherit the scope at transaction entry, even when the transaction starts without an audit actor. Entering `withDeleted` for one write leaves the hooks in the caller's original scope. The cascade explicitly includes deleted rows when finding and restoring children that share the parent's deletion timestamp. A child deleted independently stays deleted.

### Soft-delete cascade: every child is classified

When a soft-deletable parent is tombstoned, `softDeleteCascade` (`apps/api/src/hooks/softDeleteCascade/tombstoneChildren.ts`) does one of four things to each child relation (`childRelations`): closes it (`CLOSE_ON_PARENT_DELETE`), hard-deletes it (`HARD_DELETE_ON_TOMBSTONE`), tombstones it with the parent's `deletedAt` timestamp (the child has `deletedAt`), or leaves it alone because the relation only points at the parent (`CASCADE_EXEMPT`). On revive, `reviveCascade` (`apps/api/src/hooks/softDeleteCascade/reviveCascade.ts`) walks revivable models in topological parents-before-children order (`reviveOrder` in `reviveGraph.ts`), requires every applicable soft-deletable parent of a reviving child to be not-deleted (`parentRelations`), and locks candidate scopes (`reviveModelRows.ts`) to demote colliding conditional singletons registered in `SINGLETON_ON_REVIVE` (such as `ProjectIntegrationResource.isIdentity`) instead of crashing with a unique constraint error while preserving non-colliding rows. A child that fits none of the four delete behaviors used to be skipped silently and stayed not-deleted under a deleted parent; worse, `ruleReference:target` only fires when a row's `deletedAt` flips, so the entitlements anchored at it (`sourceDeletedAt`) and the rules naming it (`targetDeletedAt`) were never degraded. A deleted thing degrades the grants and rules that name it, it does not revoke them: the rest of the grant keeps working (Aron, 2026-11-19).

So `IntegrationResource`, `ProjectIntegrationResource`, `SegmentMember` and `IntegrationRecord` carry `deletedAt` (the first two audited, as `Project` is; `SegmentMember` and `IntegrationRecord` are `SOFT_DELETE_ONLY`, written by reconcile and webhook jobs), and each unique is plain, so a tombstone keeps its key and adding it again revives it (Aron, 2026-11-22: "revive should revive the train normally w normal exemptions"). Registering a resource (`POST /integration/:id/integrationResources`) and linking it to a project are upserts inside `db.withDeleted` with `update: { deletedAt: null }`: registering a not-deleted key refreshes its name and metadata, and a revived resource brings back the links that died with it. A record poisoned again is revived poisoned as it was, and a returning segment member is revived (`revive`), with the grants anchored at it healing. Deleting is not the only way to stop caring about a resource: `IntegrationResource.status` is `tracked`, `missing` (the provider does not show it, reported by the resource's own integration) or `untracked` (the owner stopped listening, `PATCH /integrationResource/:id`); who may make which move is a transition ([PERMISSIONS.md § Transitions](PERMISSIONS.md#transitions)). An untracked resource keeps its row and its grants but leaves the main flows: the resource list omits it (`/integration/:id/integrationResources/untracked` lists it, and filtering the main list by it is a 400) and the link rule refuses linking it to a project (`db:ProjectIntegrationResource` create needs it tracked or missing); an app that syncs or delivers events from a provider skips it too (template has neither). A deleted one is gone until its key is added again (Aron, 2026-11-20). A not-deleted untracked one stays untracked when registered again; a removed untracked one comes back only when a person registers it as `tracked` ("You have to track it to revive it", Aron, 2026-11-22). `unclassifiedChildViolations` (`validateDeleteBehavior.ts`) lists every child relation of a soft-delete parent that has none of the four behaviours; its test holds the list to the history and log rows still awaiting Aron's call (`AuditLog`, `CommunicationLog`, `CommunicationComponentVersion`, `AppEvent`, `CronJob`), and fails on any new one. Once that list is empty the check joins `validateDeleteBehavior` at boot.

The same classification and schema-graph primitives power pre-delete impact previews (`apps/api/src/lib/deleteImpact/fetchDeleteImpact.ts`, exposed as `GET /api/v1/{project,segment,artifact,integration}/{id}/deleteImpact` under each model's own delete permission): `childDeleteAction` and `cascadesInto` (`childDeleteAction.ts`) are the single classifiers shared by `tombstoneChildren`, `reviveGraph`, `validateDeleteBehavior`, `parentsWhere`, and `fetchCascadeImpact` (so a `hardDelete` parent never falsely cascades into an optional `SetNull` tombstone child); `fetchRowsToClose` (`closeOnParentDelete.ts`) evaluates `CLOSE_ON_PARENT_DELETE` categorizations identically for `closeChildren` and impact counts; `cascadeExemptRelations` (`childRelations.ts`) reads the `CASCADE_EXEMPT` complement for surviving references (`Entitlement`, `ResourceBinding`, `CustomerRelationship`); and `fetchNewlyDegradedRowCounts` (`apps/api/src/lib/deleteImpact/fetchNewlyDegradedRowCounts.ts`) walks inbound `RuleReference` edges transitively through `Segment` while excluding removed and already-degraded sources, and counts healthy `EmailTemplate` rows affected either directly (judged at their own owner scope and any downstream component scope where they win) or by resolving any affected `EmailComponent` through the owner cascade (`fetchNewlyDegradedEmailTemplateCount.ts`).

### Path Notation Utilities

Support for dot-notation field access in queries:

```typescript
import { buildNestedPath, isValidPathNotation } from '#/lib/prisma/pathNotation';

// Build nested query structure
buildNestedPath('user.email', { contains: 'example.com' });
// Returns: { user: { email: { contains: 'example.com' } } }

buildNestedPath('organization.user.email', { contains: 'test' });
// Returns: { organization: { user: { email: { contains: 'test' } } } }

// Validate path safety
isValidPathNotation('user.email');        // true
isValidPathNotation('user..email');       // false (double dots)
isValidPathNotation('user;email');        // false (invalid chars)
isValidPathNotation('a.b.c.d.e.f');       // false (exceeds max depth of 5)
isValidPathNotation('_private.field');    // false (starts with underscore)
```

**Use cases:**
- `orderBy` from query params (`buildNestedPath`)
- Simple search (`buildNestedPath`)
- Paths in batch interpolation (`isValidPathNotation`)

**Security limits:**
- Max depth: 5 levels (configurable via `MAX_PATH_DEPTH`)
- Allowed chars: `a-zA-Z0-9.` only
- No consecutive dots
- No leading/trailing dots
- No underscore prefixes (prevents access to internal fields)

---

## False Polymorphism

A row that points at one of several models uses one of two shapes, never a third.

| Kind | Columns | Use when |
|---|---|---|
| **False polymorphism** (the default) | an enum naming the model + one typed, optional FK per arm | the target always outlives the row, or the row goes with it (`onDelete: Cascade`) |
| **Dual polymorphism** | the same, + one plain id column the typed FK fills on create (`dualPolymorphismId` on the registry axis) | the row must keep naming its target after the typed FK goes null: an arm is `onDelete: SetNull` (CI rule `set-null-arm-requires-dual-polymorphism-id`), or the target can be hard-deleted (`RuleReference`). Also when an arm is composite and the row still needs one id for lookups (parent edges, audit history): a member arm keys on its owner chain, so the writer gives the id (`Entitlement` `sourceId`, `targetId`); an arm whose relation has its own id column fills it from there (`Inquiry`'s Space arm, `organizationId + spaceId`, fills `sourceId` from `sourceSpaceId`) |

**Never Rails-style polymorphism:** an enum plus a bare id with no FKs. Why: no FK constraint, no typed include, no cascade, and nothing stops the id naming a row that is gone. A hard-deletable target that a row must keep naming takes dual polymorphism instead (Aron, 2026-11-17: "If we need a hard delete, then you probably should move to dual polymorphism").

False polymorphism, the type enum + optional FKs:

```prisma
ownerModel         WebhookOwnerModel
userId             String?       @db.VarChar(36)
organizationId     String?       @db.VarChar(36)

user         User?         @relation(...)
organization Organization? @relation(...)
```

Benefits: FK constraints, type-safe includes, proper cascading.

### Special Owner Values (No FK)

Some owner enums include special values that don't map to FKs:

| Owner | FK | Purpose | Permissions |
|-------|-----|---------|-------------|
| `default` | none | Base resources available to all tenants | Read: all, Write: super admin |
| `admin` | none | Platform internal resources | Super admin only |
| `User` | `userId` | User-owned resources | User managed |
| `Organization` | `organizationId` | Tenant-branded resources | Org admin managed |

```prisma
enum EmailOwnerModel {
  default       // Base resources - no FK
  admin         // Platform internal - no FK
  Organization  // Has organizationId FK
}
```

**When to use:**
- `default` - Base templates/resources available to all tenants. Super admins can edit. Everyone can read. Typically seeded with initial data.
- `admin` - Platform's internal resources (e.g., system communications). Only visible/editable by super admins.
- `Organization` - Tenant customizations. Org admins can create/edit their own versions.

**Optional: Immutable defaults** - If you want `default` resources to be seed-only (never edited via UI), enforce this at the API layer by rejecting writes to `default` owner resources. This is a stricter pattern for resources that should never change after deployment.

**Resolution priority example** (email templates):
1. Org-specific component (if sending on behalf of org)
2. Admin override (if super admin has customized)
3. Default (seeded baseline)

### Ancestor Owner Columns

Every `ownerModel` axis injects ancestor owner columns intrinsically, and a non-owner filing axis (such as `Inquiry`'s `sourceModel` and `targetModel`) opts in with `injectAncestorOwnerColumns: true`: whenever the axis names a model that has an `ownerModel` axis of its own, the row receives that record's owner columns beside its own (`axisInjectsAncestorOwnerColumns` / `ancestorOwnerColumnArms`). This is about where a row is filed, not about authority: Project receives ancestor columns on `Inquiry` though it is no permission delegate (those are `DELEGATE_MODELS`, PERMISSIONS.md), whereas pointer/reference axes like `Entitlement.sourceModel` and `TagAttachment.resourceModel` leave the flag off (`Setting.resourceModel` is not yet opted in pending `ProjectIntegration` parent-edge resolution and backfill). A Token with `ownerModel: Integration` requires `integrationId` and also receives its integration's `userId` / `organizationId` / `spaceId`, so tenancy scans stay plain column filters. `packages/db/src/registries/ancestorOwnerColumns.test.ts` (Aron, 2026-11-19) verifies that every owned arm on an injecting axis maps every column of its target's `ownerModel` axis and has no cycles. The `falsePolymorphism:ancestorOwnerColumns` hook injects them from that record on create and upsert through `injectAncestorOwnerColumns`, which the test factory and `validatePseudoRecordsPermission` (used by submodel, deferred-create, and `createInquiry` permission checks) also call, so those paths inject the same ancestor owner columns for active parents (persisted writes also resolve soft-deleted parents via `db.withDeleted`); the write rule neither requires nor forbids them, and request bodies never supply them.

The parent's columns come from its `ownerModel` axis, and the chain needs no config: the record already holds what its own axis received, so one pass brings the whole chain (a token gives an inquiry its integration and that integration's owner). Which column receives which parent column is read from the Prisma relations, never from column names (`packages/db/src/registries/ancestorOwnerColumns.ts`, through `polymorphicArmColumns` in `packages/db/src/utils/polymorphicArmColumns.ts`): for each owner kind both axes point at, the arm relations name the same field of that kind's row (`Token.space` on `organizationId` + `spaceId`, `Inquiry.targetSpace` on `targetOrganizationId` + `targetSpaceId`), so those columns pair as `{ fromColumn, toColumn }`. `wherePolymorphicPartyIsOneOf(model, side, [{ ownerIdsByModel }])` (`packages/db/src/registries/wherePolymorphicPartyIsOneOf.ts`) is "this owner's rows, and those of what it holds" as one flat filter on those columns, the owner given by the models it is keyed on (`{ Organization: id, Space: null, User: null }`); the inquiry lists use it, since an inquiry is not a submodel and has no permission placement. A submodel's list under an owner uses `submodelOwnerWhere` instead, the same placement its permission check made, so the list and the check can't drift (PERMISSIONS.md § Lists under an owner).

Persisted writes resolve ancestor owner columns from the stored parent, including a soft-deleted parent. An in-memory factory build resolves the same columns from the supplied parent for each relation. When both ends of an inquiry point to integrations, each end receives its own axis's ancestor owner columns independently. See [test factories](TESTING.md) for examples.

### Back-Relations Over Shared Key Columns

Arms of one axis share columns: an `OrganizationUser` arm's keys (`organizationId`, `userId`) are a prefix of a `SpaceUser` arm's, and the `Organization`, `Space` and `User` arms reuse the same columns alone. A back-relation is defined by its columns, not by the discriminator, so it also takes in the rows of every deeper arm that carries those keys:

- `OrganizationUser.targetEntitlements` holds the member's `SpaceUser` rows too.
- `Organization.sourceEntitlements`, `User.sourceEntitlements` and `Space.sourceEntitlements` hold member-anchored rows.
- `OrganizationUser.auditLogsAsSubject` holds `SpaceUser` subjects.
- Owner axes behave the same way: `OrganizationUser.tokens` holds the member's `SpaceUser` tokens.

A read, filter or cascade through such a back-relation must carry the arm's discriminator (`targetModel: 'OrganizationUser'`, `subjectModel: …`). The primitives do this for you: `includeTargetEntitlements(model)` for holder reads, `childRelations`' `arm` for the soft-delete cascade, `auditHistoryWhere` for audit history. Use them rather than the bare relation. Nothing enforces this yet. A CI rule has been proposed (a relation filter or include over a shared-column back-relation without its discriminator), pending Aron's decision.

See [HOOKS.md](HOOKS.md#false-polymorphism) for validation.

---

## Entitlement

`packages/db/prisma/schema/entitlement.prisma`. One row per entitlement a member or delegate holds. The rules for granting and reading them are in [PERMISSIONS.md](PERMISSIONS.md#entitlements); this is the storage.

A row is a directed edge in the standard names ([NAMING.md](NAMING.md)):

| Column | Holds |
|---|---|
| `sourceModel`, `sourceId`, `sourcePath` | the **anchor**: the record the entitlement acts from, reached from the entitled record along `sourcePath`. `sourceModel` is any of the 17 rebac resources (`EntitlementResourceModel`), each with a typed FK (`sourceUserId`, `sourceOrganizationId`, …, `sourceWebhookSubscriptionId`, `sourceIntegrationResourceId`, `sourceProjectIntegrationResourceId`); a member anchor keys on its owner chain (`OrganizationUser` → `sourceOrganizationId` + `sourceUserId`, `SpaceUser` → `sourceOrganizationId` + `sourceSpaceId` + `sourceUserId`). |
| `sourceDeletedAt` | a copy of the anchor's `deletedAt`, stamped by `ruleReference:target` |
| `targetModel`, `targetId` | the **holder**: `Token`, `Integration`, `OrganizationUser` or `SpaceUser` (`EntitlementTargetModel`). A delegate by its id (`targetTokenId`, `targetIntegrationId`); a member by its owner chain (`targetOrganizationId` + `targetUserId`, plus `targetSpaceId` for a `SpaceUser`) |
| `resource` | the model the actions apply to (`EntitlementResourceModel`) |
| `actions` | `String[]`, the actions held, GIN-indexed |
| `where` | `Json?`, a json-rules condition over the entitled record that never holds on a missing value ([PERMISSIONS.md](PERMISSIONS.md#what-a-rule-may-exclude)) |
| `lens` | `Json?`, a json-rules lens narrowing: what the holder sees of what the grant reaches (records and their shape). One per grant: an equal row with a new lens replaces the held one ([building entitlements](../../packages/permissions/src/rebac/ENTITLEMENTS.md#the-lens)) |
| `deletedAt` | the row's tombstone |

- **No grantor column.** The grantor is the target's owner, re-walked live by the permissions library.
- **Both ends are dual-polymorphic** (`dualPolymorphismId`) (`sourceId`, `targetId`, from the typed FK on create), as on `RuleReference`. The enums store model names, and the API reads and writes the rows as stored: a writer gives `EntitlementInput` (`resource`, `actions: string[]`, `where?`, `sourceModel`, `sourceId`, `sourcePath?`, `lens?`) and `toEntitlementCreateData(inputs, holder, anchors)` (`packages/db/src/entitlements`) fills in each arm's keys off rows the writer already holds: the holder as read, and the anchors from `fetchEntitlementAnchors` (one read per anchor model, tombstones included). It copies each anchor's `deletedAt` into `sourceDeletedAt`, so a row written on a tombstoned anchor (a factory, a hook; the grant check refuses one on the route) is born stamped. The writer refuses an anchor that does not exist with a 422 (`missingAnchors`). Arm column values come from `polymorphicArmColumnValues` (`packages/db/src/utils/polymorphicArmColumns.ts`). The library's entry shape (`resource: 'db:Integration'`, `anchor: { resource, id, path? }`, actions as a map) exists only at the permissions boundary: `toEntitlementEntry`, `toEntitlementInput` and `entitlementEntriesOfHolder` in `@template/permissions` (`packages/permissions/src/entitlementRows.ts`).
- **A member arm carries the member's whole owner chain** (Aron, 2026-11-11), as `Inquiry`'s and the owner axes' do. Why: the row then carries its tenant, so tenant filters and the audit hook read it, and a space transfer re-keys a moved member's rows by `ON UPDATE CASCADE` with the member ([Foreign Keys](#foreign-keys), the `spaceKeyColumns` test). A composite arm holds no single id, so its `sourceId` / `targetId` is the member's id as the writer gives it, and `dualPolymorphismIdConflicts` requires every key beside it. The keys of an `OrganizationUser` arm are a prefix of a `SpaceUser` arm's, so the relation `OrganizationUser.targetEntitlements` also reaches the member's `SpaceUser` rows: a holder read names its model (`includeTargetEntitlements(model)`), and the soft-delete cascade keeps each relation to its own arm (`childRelations`, the `arm` discriminator).
- **The target owns the row.** Target FKs cascade at the database; `softDeleteCascade` tombstones a target's rows with it and revives them with it. A target that never revives (a `Token`, `SKIP_REVIVE`) keeps its rows dead.
- **The source only names the row.** Source FKs are `onDelete: SetNull`, and every source relation is in `CASCADE_EXEMPT`: an anchor's tombstone lands in `sourceDeletedAt`, and a hard-deleted anchor (a `Flow` or `WebhookSubscription`, which have no `deletedAt`) nulls the typed FK and leaves `sourceId` naming what went. The polymorphism rule on a dual-polymorphic axis accepts that state (FK null, plain id set), so the row can still be tombstoned with its target; a create must set the FK, never the plain id alone (`dualPolymorphismIdConflicts`).
- **Audited and soft-deleted** (`AUDIT_ENABLED_MODELS`): every created and every removed row is its own audit entry. Rows are immutable (`immutableFields` refuses a change to any column but the tombstones); a change is a removal plus a create.
- **Indexes.** (target) is a full index: not-deleted reads filter `deletedAt` on it, and the audit history read joins a target's tombstoned rows through it. One full index costs less than a partial one plus a full one. The alternative was filtering the history through each arm's own key column, but a member arm would then need its owner chain read first. (source) and (resource) are partial on not-deleted rows (`deletedAt IS NULL`). Tombstones are kept, never purged.
- **Its `where` is a rule surface.** `Entitlement` is a `RuleReference` source (the `ruleReference` hook, [HOOKS.md](HOOKS.md#application-hooks)), so the rows a `where` names by id get edges.

- **A set-null arm keeps a dual polymorphism id (CI rule `set-null-arm-requires-dual-polymorphism-id`).** Any relation on a false-polymorphic axis with `onDelete: SetNull`, to a model that can be hard-deleted, requires that axis to be registered with a `dualPolymorphismId` plain id column in `packages/db/src/registries/falsePolymorphism.ts` (as Entitlement's `sourceId`, AuditLog's `subjectId`); `Cascade` arms are exempt, since their row goes with the target, and so are relations to a soft-delete model (`registries/softDeleteModels.ts`), which is never hard-deleted, so SetNull never fires (CommunicationLog's senders). Why: when the target is hard-deleted, SetNull nulls the typed key, and without a plain id the row no longer says what it pointed at; the required-FK rule (`requiredForeignKey`, `apps/api/src/hooks/falsePolymorphism/toRules.ts`) accepts that plain id in the key's place, so the row stays valid and can still be tombstoned with its target.

Why a table and not the JSON column the holders had: "who holds what on this record?" becomes a query, and each grant and revocation is audited on its own.

### Tokens

A `Token` is soft-deleted and audited, and never revived (`SKIP_REVIVE`; it is no longer in `HARD_DELETE_ON_TOMBSTONE`). Revoking (`DELETE /token/:id`) and `redactUser` tombstone it; a tombstoned token is not found at sign-in. It tombstones with its owner (user, member, tenant or integration) and stays dead when the owner is revived, and so do its entitlement rows. Why: once a token's grants are audited rows, they should stay explainable after it dies, and a revived token would re-grant access nobody decided on now.

### Inquiries and rule references

When a party of an inquiry (source or target, each kind) is soft-deleted, its open inquiries (not approved, denied or canceled) are canceled in the same cascade: `status: canceled`, never tombstoned (`CLOSE_ON_PARENT_DELETE`, `apps/api/src/hooks/softDeleteCascade/closeOnParentDelete.ts`). Every inquiry stays not-deleted as the record, so the side still there sees its request canceled instead of missing, and the party shows as deleted. Reviving the party leaves a canceled inquiry canceled. No party can be hard-deleted: every party model is soft-delete (`preventHardDelete`), and `validateDeleteBehavior` refuses at boot a closed model with a hard-deletable parent; a party that had to be hard-deleted would be named by a true-polymorphic pair (model + id, as `RuleReference` targets are), not a foreign key. Why: an inquiry whose party is gone can no longer be answered, and the record of it should not vanish (Aron, 2026-11-16, 2026-11-17). `RuleReference` gained `Entitlement` as a source and 12 more target models (`User`, `OrganizationUser`, `SpaceUser`, `Integration`, `Project`, `Token`, `Contact`, `SegmentMember`, `Inquiry`, `Flow`, `AuthProvider`, `WebhookSubscription`), so an entitlement's `where` naming any rebac resource by id has a target column. The email lens declares an id source for every referenceable model (`emailLens.ts`, labelled by `name` where the model has one), so the widening reaches email rules too: an email rule naming a recipient by id (`recipient.id equals …`) is now a `User` reference, gets an edge, and must name a not-deleted row when saved.

## Registries

Schema-level configuration in `packages/db/src/registries/`:

| Registry | Purpose | Used By |
|----------|---------|---------|
| `PolymorphismRegistry` | Axis value → required FK columns | Constraints, validation hooks, immutable fields, the helpers below |
| `ATTRIBUTE_MODELS` | 6-column typed Attribute models (`packages/db/src/lib/attributes/registry.ts`) | `validateAttributeModels`, `registerAttributeValidationHook`, typed codec/operators, immutable `locatorField` ([SETTINGS.md](SETTINGS.md)) |

| Helper (`@template/db`) | Derives |
|---|---|
| `polymorphicAxis(model, axisField)` | The axis config; throws on an unknown model or axis |
| `axisInjectsAncestorOwnerColumns(axis, value)` / `ancestorOwnerColumnArms(axis)` / `ancestorOwnerColumns(model, axis, value)` / `ancestorOwnerColumnMappings` / `fkColumnsHeldOnAxis(model, axis, value)` / `injectAncestorOwnerColumns(model, row)` | Whether an axis injects ancestor owner columns for a value (and which arms on an axis do); the columns a row receives, mapped from that record's owner columns (`{ fromColumn, toColumn }`) through the arm relations; every FK column a row holds for a value (its arm's and those received from ancestors: the write rule, the factory and the injector all read it); inject them onto the row across every axis (the hook, test factory, and `validatePseudoRecordsPermission` call it) |
| `polymorphicFkColumn(model, axisField, value)` / `requiredPolymorphicFkColumn` / `axisTargetIdColumn(model, axis, value)` | The column holding the id of the row a value points at (a composite arm answers through its relation; a member arm has none), or that and throw when there is none; that, or the axis's `dualPolymorphismId` |
| `partyFkColumns(axis)` / `emptyPartyFkColumns(axis)` | Every FK column a party uses, once each; the same as `{ column: null }`, the base a writer sets one value's columns over (`polymorphicArmColumnValues`) |
| `polymorphicPartyKey(axis, record)` | Deterministic lookup key for a party's discriminator and named `column:value` FK pairs in `axis.fkMap` order (e.g. `owner:Space:organizationId:o1:spaceId:s1`, `owner:default`); throws if any required FK column for the active arm is missing or empty |
| `wherePolymorphicPartyIsOneOf(model, parties, matches)` | Rows where any of the given parties points at one of the matches: a `ModelRow` (the party's discriminator plus its id column, the dual id on a dual party, one `in` per model), or `{ ownerIdsByModel }` (an owner's rows and those of what it holds, as one flat filter on the party's columns). One arm comes back as it is; several as `{ OR }` |
| `polymorphicFkColumns` / `rowPolymorphicAxisPointsAt` / `isArmColumns` | Every FK column for a value (a member arm has two or three); the `{ model, id }` a row points at (a dual axis by its dual polymorphism id, else the typed FK); whether a relation's columns are exactly an arm's |
| `polymorphicArmRelation` / `polymorphicArmColumnValues` | The relation an arm's FK columns form (matched by `isArmColumns`, as `childRelations` matches); the columns an arm sets to point at a row (its id, or a composite arm's owner chain off the row) |
| `conditionPolymorphicAxisPointsAtBoundRow(model, axisField)` | json-rules condition "this row's axis points at the bound row" |
| `polymorphicBindings(ownerModel, ownerId)` | The bind map `conditionPolymorphicAxisPointsAtBoundRow` reads for a `User`, `Organization` or `Space` owner: `{ userId \| organizationId \| spaceId: ownerId }` (`BIND_NAME_BY_OWNER_MODEL`, `isBindableOwnerModel`) |
| `isFalsePolymorphismRef(ref)` | A `FlexibleRef` is a model name or a `FalsePolymorphismRef` `{ model, axis, value }`; the guard tells them apart (its column is `polymorphicFkColumn(ref.model, ref.axis, ref.value)`) |
| `polymorphicSchema(model, axisField, { only?, omit?, extend? })` | Request-body Zod schema, one strict arm per value ([HOOKS.md](HOOKS.md#request-validation)) |

```typescript
import { PolymorphismRegistry, polymorphismConfigForModel } from '@template/db';

const config = polymorphismConfigForModel('Token');
// { axes: [{ field: 'ownerModel', fkMap: { User: ['userId'], ... } }] } | null
```

See [HOOKS.md](HOOKS.md#false-polymorphism) for how hooks use this registry.

### Parent Edges

`ParentEdgeRegistry` (`packages/db/src/registries/parentEdges.ts`, Aron, 2026-11-11): a child model names its path to its parent once, either a false-polymorphic axis (`Entitlement: { axis: 'targetModel' }`, the parent read off the axis's dual polymorphism id) or one foreign key (`{ parent, foreignKey }`). Three consumers read it:

| Consumer | Reads |
|---|---|
| Cache hook (`apps/api/src/hooks/cache/hook.ts`) | `fetchParentRows`: a child's write clears its parent's keys ([HOOKS.md](HOOKS.md#parent-edges)) |
| Audit hook (`fetchRowsCarryingTenantColumns`) | a child with no `organizationId` / `spaceId` / `userId` of its own takes its parent's tenancy for `context*Id` ([HOOKS.md](HOOKS.md#data-captured)) |
| Audit history read (`auditHistoryWhere`) | `childrenOf(record)`: a record's entries and its children's in one stream ([HOOKS.md](HOOKS.md#reading-the-log)) |

Why one registry: the cache traversal, the audit tenancy and the history read are the same fact ("this row's change is a change to that row"), and stating it once keeps them from drifting. Register a child only when a consumer would otherwise special-case it; a model with its own tenant columns and its own cache keys needs no edge.

---

## Schema Reference

For complete model definitions, relationships, and fields, see the schema files directly:

**Location:** `packages/db/prisma/schema/`

**Core Models:**
- `user.prisma` - User accounts and authentication
- `account.prisma` - BetterAuth account data (passwords, OAuth)
- `authProvider.prisma` - Multi-provider auth configuration (OAuth/SAML)
- `organization.prisma` - Multi-tenant organizations
- `organizationUser.prisma` - Organization memberships and roles
- `space.prisma` - Flexible containers within organizations
- `spaceUser.prisma` - Space memberships (requires organization membership)
- `token.prisma` - API tokens (user/org/space/member/integration scoped); soft-deleted, never revived ([Tokens](#tokens))
- `entitlement.prisma` - one row per entitlement a member or delegate holds ([Entitlement](#entitlement))
- `webhookSubscription.prisma` - Webhook configurations
- `project.prisma` - `Project`: a unit of work an owner organizes things around (name, optional description). False-polymorphic over all five owners (User, OrganizationUser, Organization, Space, SpaceUser); names are unique per owner among not-deleted rows, so one repo can be a project in several tenants. Taggable (`TagResource.Project`). Routes: `/me/projects` and `/{organization,organizationUser,space,spaceUser}/:id/projects` to create and list, `/project/:id` to read, update and delete
- `inquiry.prisma` - False polymorphic inquiry system
- `integrationRecord.prisma` - One record's standing in one integration (false-polymorphic over `WebhookModel`); `poisonedAt` makes sendWebhook skip the record. Soft-deleted with its integration and its record
- `integrationResource.prisma` / `projectIntegrationResource.prisma` - `IntegrationResource`: one thing in the external system an integration reaches (`kind` + `externalId`, checked against the `@inixiative/integrations` catalog, unique per integration with tombstones included so re-registering revives it, plus `metadata`); `ProjectIntegrationResource` links one to a `Project` and optionally to its `ProjectIntegration` (`projectIntegrationId`), carrying `isIdentity` (at most one not-deleted `isIdentity = true` resource per `ProjectIntegration`, partial unique index + DB consistency hook). Both are entitlement anchors and rule-reference targets, soft-deleted with their parents or on their own ([Soft-delete cascade](#soft-delete-cascade-every-child-is-classified)); `status` is `tracked`, `missing`, or `untracked`. Routes: `POST`/`GET /integration/:id/integrationResources` (and `.../untracked`), `POST`/`GET /integration/:id/projectIntegrations`, `DELETE /projectIntegrationResource/:id`, `PATCH`/`DELETE /integrationResource/:id`
- `customerRelationship.prisma` - Customer relationships (false-polymorphic customer User/Organization/Space → provider)
- `segment.prisma` / `segmentMember.prisma` - Segments: a provider-owned (false-polymorphic over `ProviderModel`) named set of its customer relationships. Every segment has json-rules `conditions` over the segment lens; `static` is computed when created or its conditions change, `dynamic` is recomputed continuously by the reconcile jobs. Reconcile writes the members the rule decides; `SegmentMember.manualMembership` includes or excludes one customer by hand. Members are soft-deleted: a removed member is tombstoned and one that comes back is revived. See [SEGMENTS.md](SEGMENTS.md) for rules, reconciliation, API routes and the Owned/Memberships pages
- `flow.prisma` - `Flow`: one user's short-lived walk through a registered flow (`flowKey`, resolved `steps`, optional `returnUrl`); deleted after 15 idle minutes. See [FLOWS.md](FLOWS.md)
- `contact.prisma` - Unified contact-info entries (phone/email/social handles), false-polymorphic owner (User/Organization/Space), per-type validation registry, per-owner uniqueness on `(ownerModel, …, type, valueKey)`, optional row-level `permissionRules` for sharing
- `setting.prisma` - `Setting`: dual-polymorphic typed key/value settings across `User`, `Organization`, `Space`, `OrganizationUser`, `SpaceUser`, `Project`, `Integration`, `ProjectIntegration`, and `IntegrationFamily`, backed by the reusable 6-column Attribute model capability (`ATTRIBUTE_MODELS`), code-first setting trees (`SETTING_TREES`), Postgres `GIN` index on `valueJsonArray`, and per-key compiled ReBAC (`settingResourcePermission`). See [SETTINGS.md](SETTINGS.md)
- `integrationFamily.prisma` - `IntegrationFamily`: one vendor's shared access, set up before its products (FEAT-034, R-2026-11-29-03, R-2026-11-29-04). `key` is the catalog's family, the Prisma enum `IntegrationFamilyKey` (`google`, `github`, `atlassian`, `inixiative`) mirrored from `@inixiative/integrations` as `Provider` is (a test holds the mirror), immutable; the five `Integration` owners under the same false polymorphism. An owner may hold several families of one key (three GitHub organizations); `name` tells them apart, unique among the owner's not-deleted families through per-owner-model partial uniques exactly as `Integration.name` (a duplicate is 409). A family is created explicitly (`POST /{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id}/integrationFamilies` with `{ key, name }`, gated by `db:IntegrationFamily` `create`) and renamed with `PATCH /integrationFamily/:id` (`manage`; `key` stays). A family created automatically (a grouping-only join, `DEFAULT_INTEGRATION_FAMILIES`) is named after the catalog family (`Atlassian`), with ` 2`, ` 3`… when the owner already holds that name (`fetchFreeIntegrationFamilyName`, over the shared `integrationFamilyName`). The free name is picked before the insert, so a concurrent explicit set-up of that same name can win and the connect then fails with 409; retrying picks the next name. A cascade-revived one-per-project link that collides is accepted and may double. `Integration.integrationFamilyId` (optional, `onDelete: Restrict`, refused after create) is the only membership: creating a catalog integration whose provider belongs to a family (`createIntegration`, `findOrCreateIntegrationFamilyIdToJoin`, under `db.findForUpdate(..., { upserting: true })` on the owner's key) joins the owner's family of that key when there is exactly one and needs `integrationFamilyId` when there are several (422, asking to choose); when there is none, a product that signs in through the family (the catalog lists the family among its auth methods, `providerAuthenticatesThroughIntegrationFamily`: Drive, Gmail) is refused (422, asking to set one up first), and a grouping-only product (Jira, Confluence, `githubOrganization`, Chorus, Oracle) creates the owner's family and joins it. Only a newly created integration joins this way: reconnecting a one-per-owner product keeps the family it has (`validateKeptIntegrationFamily`), refused with 422 when that family is removed or when a different `integrationFamilyId` is passed; a custom integration may name any family of its owner. The `integrationFamilyMembership` hook checks every write, a nested `integrationFamily: { connect }` included (projected through `applyWriteDataOverPreviousRow`; a nested create is refused): the member's owner must be the family's, and a catalog provider may join only a family of the key the catalog names for it (a provider in none, none), else 422. The family is a soft-delete parent of its members: removing it removes them, and reviving it revives, by the ordinary cascade, what was tombstoned with it. It has its own setting tree, `db:IntegrationFamily` rules (`db:Integration`'s owner rules without `delegateFull`), audit history, and is an entitlement anchor and rule-reference target. It holds no credentials: template has no credential model yet (see the ticket). Routes: the owner `integrationFamilies` create and list routes, `GET`/`PATCH`/`DELETE /integrationFamily/:id` (the family alone: its members are listed by the owner's integrations route with `searchFields[integrationFamily][id]`, each read under `db:Integration`; its products come from the catalog's `providersInIntegrationFamily` on the client), `GET`/`PATCH /integrationFamily/:id/settings`
- `projectIntegration.prisma` - `ProjectIntegration`: links a `Project` to an `Integration` within the same tenant boundary (`projectIntegrationOwner` hook + cross-org space transfer tombstoning); a person's integration links to their own project, never to another person's, and to a project no person owns only when its provider is `projectPerUser`; parent-edged to `Project`, audited and soft-deleted; a plain unique on `(projectId, integrationId)`, so linking again revives the link (upsert inside `db.withDeleted`). See [SETTINGS.md](SETTINGS.md). `INTEGRATION_ONE_PER` (`packages/shared/src/integrations/integrationOnePer.ts`) lets a provider allow one live integration per owner (`owner`), one live link per project (`project`), or one link per project for each user plus one with no user (`projectPerUser`: each member's own, beside a shared one); the create paths enforce it, and an integration's `provider` cannot change after create. Connecting a one-per-owner provider (`createIntegration`) locks the owner's key and updates the owner's one row for that provider if there is one, reviving it if removed (the cascade brings back the settings, links and entitlements removed with it, as any revive does), so the owner never holds a second row. A revive always revives; only a link onto a project that has since linked another integration of a one-per-project provider stays removed (`createIntegration` checks them in one batch with `fetchOtherOnePerProjectLinks`), so the project, or that user on it, keeps the link it has. `DEFAULT_INTEGRATION_FAMILIES` (`packages/shared/src/integrations/defaultIntegrationFamilies.ts`, empty in template) lists the families every owner gets: the `defaultIntegrationFamilies` hook creates one of each for every new `User`, `Organization`, `OrganizationUser`, `Space` and `SpaceUser`, and the soft-delete cascade removes and revives them with the owner (an app with Chorus and Oracle registers `inixiative`). Linking a project (`validateNoOtherOnePerProjectLink`) refuses a second live link of a one-per-project provider with 409 (`projectPerUser` counts only links with the same `userId`); re-linking a project revives the link

**Communications:**
- See [COMMUNICATIONS.md](COMMUNICATIONS.md#database-models) for email template models

Each schema file is self-documenting with:
- Model definitions
- Field types and constraints
- Relations and foreign keys
- Unique constraints and indexes
- Enums and their values

**Why schema files over docs?** Schema files are the source of truth and stay in sync automatically. Duplicating schema definitions in documentation creates a maintenance burden.
