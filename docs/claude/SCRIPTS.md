# Scripts & Commands

<!-- toc:start -->

## Contents

- [Script Locations](#script-locations)
  - [scripts/ Structure](#scripts-structure)
- [Development](#development)
- [Database](#database)
- [Testing](#testing)
- [Linting](#linting)
  - [Lint Check Scripts](#lint-check-scripts)
  - [CI Rule Scripts](#ci-rule-scripts)
- [Setup Scripts](#setup-scripts)
- [Deployment Scripts](#deployment-scripts)
- [Docker](#docker)
- [Worktrees](#worktrees)
- [Writing New Scripts](#writing-new-scripts)
- [AI Workspace](#ai-workspace)
  - [Workflow](#workflow)

<!-- toc:end -->


---

## Script Locations

| Directory | Purpose | Committed |
|-----------|---------|-----------|
| `scripts/` | Shared shell scripts, deployment, db ops | Yes |
| `init/` | Interactive infrastructure provisioning TUI (Bun + Ink) | Yes |
| `scripts/setup/` | Project initialization, env sync | Yes |
| `scripts/db/` | Postgres/Redis operations | Yes |
| `scripts/deployment/` | Deploy, env injection | Yes |
| `tmp/` | Temporary files, AI workspace, local experiments | No (.gitignore) |

### scripts/ Structure

```
scripts/
├── setup/
│   ├── check-prereqs.sh    # Verify bun, docker, etc.
│   ├── setup.sh            # Full project setup
│   ├── sync-env.sh         # Sync .env from examples
│   └── init.sh             # Legacy shell bootstrap notes
├── db/
│   ├── dump.sh             # Export database
│   ├── restore.sh          # Import database
│   ├── clone.sh            # Clone remote → local (with webhook cleanup)
│   ├── push-dev.sh         # db:push:dev — worktree-aware, refuses non-local DATABASE_URLs, regenerates the Prisma client after the push
│   ├── reset-local.sh      # db:reset:local — empties this checkout's local database only
│   ├── push-local.sh       # the destructive push behind db:push:force and push-dev.sh; local DATABASE_URL only, carries the consent for Prisma's AI-agent guard
│   ├── release.sh          # Release-time database step
│   ├── pg-init.sh          # Postgres initialization
│   ├── minio-init.sh       # MinIO container entrypoint (creates the four base buckets)
│   ├── minio-provision.sh  # Ensure buckets exist (setup + worktree:create)
│   ├── minio-remove.sh     # Remove buckets, reporting each (worktree:destroy)
│   ├── s3.sh               # Signed S3 calls with curl --aws-sigv4, sourced by both
│   ├── wait-postgres.sh    # Wait for postgres ready
│   └── wait-redis.sh       # Wait for redis ready
├── deployment/
│   ├── deploy.sh           # Deploy to environment
│   ├── with-env.sh         # Run command with env vars
│   └── wait-for-api.sh     # Health check wait
├── cleanup-scan/
│   └── record.sh           # cleanup-scan:record — full check on a clean HEAD, then records HEAD as scanned for the push gate
└── worktree/
    ├── create.sh           # Provision an isolated worktree on a slot (DBs, buckets, env, deps, artifacts)
    ├── destroy.sh          # Tear a worktree down and free its slot
    ├── list.sh             # Worktrees with slot, branch, ports
    ├── ports.sh            # Re-apply this checkout's registry ports to its env files (setup runs it)
    └── lib.sh              # Shared helpers (sourced by the scripts above)

init/
├── index.tsx                    # bun run init entrypoint
├── app.tsx                      # Ink app shell
├── tasks/                       # Provider setup logic
├── views/                       # Task/launch views
└── tests/                       # Fixtures and mocks

Database utilities (packages/db/prisma/):
├── seed.ts                       # Seed script with UUID validation
└── truncateWebhookSubscriptions.ts  # Clear webhooks (local/test only)
```

---

## Development

From root `package.json`:

```bash
# Run all local services (api, web, worker, db)
bun run local

# Run specific services with Turborepo filtering
turbo watch local#api
turbo watch local#web
turbo watch local#admin
turbo watch local#superadmin
turbo watch local:worker#api

# Start database containers
bun run local:db        # docker-compose up -d --wait
```

**Development (from root):**
```bash
bun run local                              # All services with Turborepo watching
turbo watch local#api                      # Just API with hot reload
turbo watch local:worker#api               # Just worker with hot reload
bun run with prod api turbo watch local#api # API with prod env
```

**Production (from root):**
```bash
bun run start:api                          # Start API server
bun run start:worker                       # Start background worker
bun run start:web                          # Start web preview
```

**Direct execution (from apps/api):**
```bash
cd apps/api
bun run local           # bun --hot src/index.ts (API with hot reload)
bun run local:worker    # bun --hot src/jobs/worker.ts (worker with hot reload)
bun run start           # Production API
bun run start:worker    # Production worker
bun run build           # Build to dist/
```

**Note:** Direct execution only watches files within that app. For workspace dependency watching, use Turborepo commands from root.

---

## Database

```bash
# Schema operations (proxied to @template/db)
bun run db:generate          # Generate Prisma client
bun run db:push              # Push schema (dev only)
bun run db:migrate           # Create migration (after launch)
bun run db:deploy            # Apply migrations (after launch; pre-launch prod uses db push, see DATABASE.md)
bun run db:studio            # Open Prisma Studio
bun run db:seed              # Seed database
bun run db:seed --prime      # Include prime dev data

# Database operations (scripts/db/)
bun run db:dump              # Export to file
bun run db:restore           # Import from file
bun run db:clone [env]       # Clone remote → local (auto-truncates webhooks)
bun run db:truncate:webhooks # Clear webhook subscriptions (local/test only)

# Reset (down + up + push + seed)
bun run reset:db
```

---

## Testing

```bash
# Run all workspace tests
bun test                # → bun run '--filter=*' test

# Run specific workspace
bun run --filter=api test
bun run --filter=@template/db test
```

From `apps/api`:

```bash
cd apps/api
bun test                # Uses with-env.sh to inject .env.test
bun test src/modules/user  # Run specific tests
```

---

## Linting

```bash
# Check all (biome)
bun run lint

# Fix all
bun run lint:fix

# Format only
bun run format
```

From `apps/api`:

```bash
cd apps/api
bun run lint            # Check src/ only
bun run lint:fix
```

### Lint Check Scripts

Additional checks run after Biome (used in CI, optional pre-commit):

```bash
# Check import aliases (enforces #/ not ../)
./scripts/lint/check-import-aliases.sh

# Check generated files are up-to-date
./scripts/lint/check-generated-files.sh

# Run all post-Biome checks
./scripts/lint/run-post-biome-checks.sh
```

**check-import-aliases.sh:**
- Scans TypeScript files for relative imports (`../`)
- Fails if any internal imports don't use `#/` alias
- Enforces consistent import style across codebase

**check-generated-files.sh:**
- Verifies Prisma client is up-to-date
- Verifies OpenAPI SDK is up-to-date
- Fails if `db:generate` or `openapi:generate` need to be run

**run-post-biome-checks.sh:**
- Orchestrates all custom checks
- Used in CI pipeline after Biome
- Can be added to pre-commit hooks

### CI Rule Scripts

Additional CI rules live under `scripts/ci/rules` and run alphabetically by filename:

```bash
# Run all CI rules
./scripts/ci/run-ci-rules.sh

# Run CI rule self-tests against rule-violations fixtures
./scripts/ci/run-ci-rules.sh --test

# Individual rules
./scripts/ci/rules/no-jest.sh
./scripts/ci/rules/no-vitest.sh
./scripts/ci/rules/ui-tests-serialize-factory-records.sh
```

Rule self-test fixtures live at:
- `scripts/ci/rule-violations/<rule>/pass`
- `scripts/ci/rule-violations/<rule>/fail`

Each `pass`/`fail` folder can contain one or more case subfolders (run alphabetically), e.g.:
- `scripts/ci/rule-violations/no-jest/fail/dependency`
- `scripts/ci/rule-violations/no-jest/fail/import`
- `scripts/ci/rule-violations/no-jest/fail/global`

A rule exits 1 for a reported violation and 2 when it crashed (a TypeScript detector's uncaught error or unhandled rejection, through `scripts/ci/rules/lib/exitTwoWhenDetectorCrashes.ts`, which every detector imports directly or through `ciRuleRunner.ts`). A `fail` case passes its self-test only on exit 1, so a case cannot pass because its detector threw: a detector reports what it cannot read as a violation instead of throwing.

**no-jest.sh:**
- Fails on Jest dependencies in `package.json`
- Fails on Jest imports/global usage in source and tests

**no-vitest.sh:**
- Fails on Vitest dependencies in `package.json`
- Fails on Vitest imports in source and tests

**no-bare-test-app.sh:**
- Fails on `new OpenAPIHono` / `new Hono` in any `*.test.ts(x)`; tests mount routes and middleware through `createTestApp`, so a response carries the production validation hook, error envelope and request context

**doc-freshness.sh:**
- Fails when `docs/claude/**`, `AI/ENTRYPOINT.md`, `FEATURES.md` or `apps/*/CLAUDE.md` names a repo path that doesn't exist, a `path:line` / `path#La-Lb` past the end of the file, a `<doc>.md#<heading>` with no such heading, or a backticked camelCase/PascalCase name that appears nowhere in the code (comments don't count)
- Skips fenced code and sections headed "Under construction" or "Migrations in progress"
- External or illustrative names: `scripts/ci/doc-freshness/allow.txt` (`<doc>\t<value>` scopes one to a doc). References that were stale before the rule: `scripts/ci/doc-freshness/baseline.txt`, reported but not failed; an entry that stops occurring fails until its line is deleted
- Warns, never fails, when the branch changes code whose `@atlas` `@partOf` concept lists docs in `.atlas/concepts.ts` and touches none of them

**Fence rules** (`uuidv7-ids`, `one-middleware-chain`, `one-permission-check-path`, `no-raw-locks`, `no-db-params`, `bearer-only-auth`, `entitlement-writer-only`, `no-object-from-entries`, `no-logic-in-barrels`, `no-manual-deleted-at-null`, `no-default-order-by-created-at`, `no-api-query-or-mutation-lambdas`) scan the whole tree through `scripts/ci/rules/lib/ciRuleRunner.ts`. Each keeps its data in `scripts/ci/<rule>/`:
- `exempt.txt`: `<key>\t<reason>`, a named, deliberate exception. The reason is required, and an entry that no longer matches fails.
- `baseline.txt`: the violations that predate the rule, written by `bun scripts/ci/rules/lib/<detector>.ts --write-baseline`. Listed violations are reported, not failed, so the rule fences new code at once while the old is burned down. Keys name a violation by content (model, mount path, function and parameter, SQL text), not by line, so a new violation in a listed file fails; an identical repeat is `<key>#2`. An entry that stops occurring fails until its line is deleted, and in a git checkout a line the merge base's baseline lacks fails, so the baseline only shrinks. A rule that takes no exemptions fails on an `exempt.txt`. Template has no baselines; downstream repos start with one.

**uuidv7-ids.sh:**
- Fails on a Prisma model whose primary key is not exactly `id String @id @default(dbgenerated("uuidv7()")) @db.VarChar(36)` (attribute order free), including a composite `@@id`
- Fails on a `randomUUID()` / `crypto.randomUUID()` call in `apps/` or `packages/` source, tests included: mint ids with `Bun.randomUUIDv7()` (the `uuidv7` package where Bun's globals are absent, such as `packages/db` and browser code). A call that makes a secret rather than an id goes in `scripts/ci/uuidv7-ids/exempt.txt` as `<file>\t<reason>` (template: `apps/api/src/lib/utils/authProbe.ts`)
- Why: ids are time-ordered, and `paginate()`'s `{ id: desc }` tiebreaker and cursors depend on it

**one-middleware-chain.sh:**
- Fails unless `apps/api/src/routes/api.ts` runs `corsMiddleware → prepareRequestMiddleware → jwtAuthMiddleware → tokenAuthMiddleware → spoofMiddleware → auditActorMiddleware → apiRateLimit` in order, and every router is mounted after it
- A mount (`.route`, `.get`, `.all`, `.doc31`, …, chained or across lines, or a `.use` on a path with an inline handler) before the chain completes, on `routes` other than `/api`, on `app` other than `/`, or on `app`/`routes`/`apiRouter` from any other file fails unless its full path is in `scripts/ci/one-middleware-chain/exempt.txt` with a reason (template: `/health`, `/test`, `/openapi/docs`, `/api/telemetry/browser`, `/api/internal`, `/api/auth/*`, `/api/unsubscribe`)

**no-raw-transaction.sh**
- Application code and tests use the scoped client and `db.txn()`. CI checks `db.raw`, direct `$transaction` and raw SQL. The client implements the primitives. Only the ordered-list primitive may use `$queryRaw` without a listed exception outside the client.
- `scripts/ci/no-raw-transaction/exempt.txt` records each deliberate exception with its reason. Tagged queries match the SQL as well as the enclosing declaration. Missing reasons and unused entries fail CI.

**no-raw-locks.sh:**
- Fails on `FOR UPDATE` / `FOR NO KEY UPDATE` in non-test source outside `packages/db/src/client.ts` (`db.findForUpdate`), and on `FOR SHARE` / `FOR KEY SHARE` / `LOCK IN SHARE MODE` anywhere: there is no shared mode ([CONCURRENCY.md § Row Locks](./CONCURRENCY.md#row-locks-dbfindforupdate))
- Reads string and template-literal text only (comments never count); lower-case keywords count only in a string that also says `select`

**no-db-params.sh:**
- Fails on a function or method parameter (signatures in types included) named or destructuring `db`/`txn`/`tx`/`prisma` (or `_db`, …), or whose type mentions `Db`, `PrismaClient`, `TransactionClient` or `typeof db`, outside tests and `packages/db`
- Use the scoped client, `import { db } from '@template/db'`, which resolves to the open `db.txn()` through AsyncLocalStorage. The only code that takes a client is the client itself and json-rules' Prisma planner, which lives outside the app

**entitlement-writer-only.sh:**
- Fails, in non-test source under `apps/` and `packages/` outside `apps/api/src/lib/permissions/changeEntitlements.ts`, on a write to entitlement rows: a write method on the delegate (`<x>.entitlement.create`, `createMany`, `createManyAndReturn`, `update`, `updateMany`, `updateManyAndReturn`, `upsert`, `delete`, `deleteMany`), `delegate('Entitlement')`, or a nested write through `sourceEntitlements` / `targetEntitlements` (`create`, `connect`, `set`, …). Reads are free
- An exception goes in `scripts/ci/entitlement-writer-only/exempt.txt` as `<file>:<key>\t<reason>`, only for a write the system makes from the schema, never one a caller asks for (template: the `memberSelfGrant` hook writing the self-grant, the `fullDelegate` hook tombstoning a delegate's rows when it is made full, and the rule-reference target hook stamping `sourceDeletedAt` when an anchor is tombstoned or revived)
- Why: the grant check lives inside the one writer ([PERMISSIONS.md § Changing Entitlements](./PERMISSIONS.md#changing-entitlements)). A write anywhere else is a second door the check does not stand in. A review that finds a write beside the writer reports a hole, not a style note

**one-permission-check-path.sh:**
- Fails, in non-test source under `apps/` and `packages/`, on `as HydratedRecord` / `<HydratedRecord>` casts outside `packages/db/src/hydrate/hydrate.ts`, literal `{ id: '' }` pseudo-record properties outside `packages/db/src/utils/pseudoRecord.ts`, and manual `hydrate*ForPermissions(...)` paired with `check(...)` outside `packages/ui/src/lib/hydrateAndCheckPermission.ts`
- Why: `hydrate`, `hydrateMany`, and `check` accept `Record<string, unknown>`, unsaved pseudo-records go through `pseudoRecord(model, fields)` (or `validatePseudoRecordPermission` / `validatePseudoRecordsPermission` on the API), and frontend hydrate-and-check calls standardize on `hydrateAndCheckPermission`

**bearer-only-auth.sh:**
- Fails, in non-test source under `apps/` and `packages/`, on `cookieCache`, `credentials` set to `'include'`, `withCredentials`, `document.cookie`, any session lookup (a `getSession(...)` or `findSession(...)` call, or a read of the `session` table: `<x>.session.findUnique`, `findUniqueOrThrow`, `findFirst`, `findFirstOrThrow`, `findMany` or `count`), importing BetterAuth's `bearer` plugin, and building a session credential (importing or re-exporting `makeSignature`, `setRequestCookie`, `setSessionCookie`, `serializeSignedCookie`, `signCookieValue` or `createHMAC` from better-auth, `@better-auth/*` or better-call; a namespace import or re-export of a signer module; any reference to `createSession`: property, string element access or destructuring). No `exempt.txt`; one named file, `apps/api/src/lib/auth/withThrowawaySession.ts`, may build a session credential ([AUTH.md](./AUTH.md#account-changes-through-betterauth-withthrowawaysession))
- Why: API auth is bearer-only and session-free ([AUTH.md](./AUTH.md#overview)). A person presents a JWT; a session exists only inside BetterAuth's `/api/auth/*` handler for the sign-in handshake, and `jwtHandoffPlugin` swaps it for a JWT. A cookie path was a second way in, a session lookup is a second way to resolve a person, and the `bearer` plugin turns a session token into a credential. A session built anywhere but the throwaway-session helper is a session that can outlive its one server call

**no-object-from-entries.sh:**
- Fails on `Object.fromEntries` usage (calls, aliases, destructuring, `globalThis.Object.fromEntries`) in non-test source under `apps/` and `packages/`; use `es-toolkit` (`keyBy`, `mapValues`, `zipObject`, `pick`, `pickBy`, `omit`, `omitBy`) instead ([STYLE.md § Object & Collection Transforms](./STYLE.md#object--collection-transforms))
- Genuine Web-API iterable conversions (`URLSearchParams`, `Headers`) with no `es-toolkit` equivalent go in `scripts/ci/no-object-from-entries/exempt.txt` as `<file>:<key>\t<reason>`

**no-lodash-es-toolkit-compat-or-direct-is-equal.sh:**
- Fails on any `lodash*`, `lodash-es*`, `@types/lodash*`, or `es-toolkit/compat*` import, re-export, type import, `require`, `require.resolve`, `mock.module`, or `package.json` entry (including `npm:` aliases, `overrides`, `resolutions`, and workspace catalogs) across the repository; requires named imports/re-exports for `es-toolkit` (banning namespace, star, default, `require`, and dynamic loads) and bans `isEqual` from `es-toolkit` or its subpaths; use named `es-toolkit` core imports and `isEqualValue` from `@inixiative/json-rules` instead.

**no-default-order-by-created-at.sh:**
- Fails on `defaultOrderBy` ordering by `createdAt` (string, object, or array) or `orderBy` ordering by `createdAt` passed directly to `paginate` / `cursorPaginate` in non-test source under `apps/` and `packages/` (`R-2026-12-29-01`)
- Why: primary keys are time-ordered UUIDv7s and `paginate()` / `cursorPaginate()` already default to `{ id: 'desc' }`; omit `defaultOrderBy` to get newest-first ordering without a redundant `createdAt` sort

**no-logic-in-barrels.sh:**
- Fails when a barrel `index.ts(x)` file defines functions, classes, or top-level control flow; move logic to named sibling files and re-export ([STYLE.md § Minimal Index Files](./STYLE.md#minimal-index-files), [NAMING.md](./NAMING.md))
- Excludes non-barrel entrypoints (app `src/index.ts`, TanStack Router `routes/.../index.tsx`, inquiry service directories); other registration entrypoints go in `scripts/ci/no-logic-in-barrels/exempt.txt` as `<file>:<key>\t<reason>`

**no-manual-deleted-at-null.sh:**
- Fails on hand-written `deletedAt: null` (or `deletedAt: { equals: null }`) inside query `where` clauses (including nested relation filters, inline `.map(...)` callbacks, `*Where` variables/builders, `andWhere`/`orWhere`, and `db.findForUpdate` filters) in non-test source under `apps/` and `packages/`; rely on `softDeleteScopeExtension` or wrap reads inside `db.withDeleted(...)` with `db.withoutDeleted(...)` ([DATABASE.md](./DATABASE.md#soft-delete-read-scoping))
- Write payloads (`data`, `create`, `update`, `set`) and negated tombstone checks (`NOT: { deletedAt: null }`) are never flagged; cascade/scope internals that deliberately opt out go in `scripts/ci/no-manual-deleted-at-null/exempt.txt` as `<file>:<key>\t<reason>`

**components-have-one-role.sh:**
- Fails when a component in `packages/ui/src` or `apps/*/app` does not have `component` and exactly one of `componentPrimitive`, `componentSection`, `componentShell` in its `@kind` ([COMPONENTS.md § Component roles](./FRONTEND/COMPONENTS.md#component-roles)). A `.tsx` in a `components` or `typeComponents` folder is a component even without a header
- Fails when a page is not `page` alone: a `.tsx` in `packages/ui/src/pages` or an app's `routes`, or any file tagged `page`. Tests are not scanned

**pages-read-through-skeleton.sh:**
- Fails when a page or component (`packages/ui/src/{pages,components}`, `apps/*/app`) uses a React Query reading hook (`useQuery`, `useQueries`, `useInfiniteQuery`, or a suspense version); wrap the data in `Skeleton` instead ([COMPONENTS.md § Loading states](./FRONTEND/COMPONENTS.md#loading-states))
- Hooks in `packages/ui/src/hooks` and `packages/ui/src/lib` are not scanned, and tests are never flagged; `Skeleton.tsx` is the one component that reads

**no-api-query-or-mutation-lambdas.sh:**
- Fails when a hand-built `{ fn: ... }` object-literal wrapper (inline or hoisted to a local variable) or raw function expression is passed to `apiQuery`, `apiMutation`, `apiQueryOptions`, or `apiBatchQuery` in non-test files under `packages/ui/src` and `apps/`
- Pass the generated `sdk` leaf directly (`apiQuery`, `apiQueryOptions`, `apiBatchQuery`, or `apiMutation` with optional `boundOptions`) and dispatch multi-owner operations through `sdk[module]` + `ownerOperationTarget`

**ui-tests-serialize-factory-records.sh:**
- For UI tests importing `@template/db/test`, requires `__serialize()` usage
- Fails on `__serialize() as any` casts

---

## Setup Scripts

```bash
# Full project setup
bun run setup           # → scripts/setup/setup.sh

# Sync env files from examples
bun run sync-env        # → scripts/setup/sync-env.sh

# Initialize project (includes Infisical setup)
bun run init            # → init/index.tsx
```

---

## Deployment Scripts

```bash
# Deploy to environment
bun run deploy          # → scripts/deployment/deploy.sh

# Run command with specific environment
bun run with <env> <app> <command>

# Examples:
bun run with local api bun run local
bun run with test api bun test
bun run with prod api bun run start
```

The `with-env.sh` script:
1. For cloud envs (dev/staging/prod): Uses Infisical if configured, else .env files
2. For local/test envs: Loads from .env files
3. Executes the command with those vars

---

## Docker

```bash
# Start Postgres + Redis
bun run local:db        # docker-compose up -d --wait
bun run start:db        # Same as local:db

# Stop containers
bun run stop:db         # docker-compose down

# Full reset
bun run reset:db        # down + up + push + seed
```

---

## Worktrees

```bash
bun run worktree:create <base-branch> <new-branch>             # Fork a new branch (fails fast if Docker/Postgres is down)
bun run worktree:create <existing-branch>                      # Attach an existing branch
bun run worktree:create <base-branch> <new-branch> --skip-db   # Docs/skills only: no databases, buckets, or schema push; Docker not required
bun run worktree:list
bun run worktree:ports [<name>]                                # Re-apply registry ports to this checkout's (or .worktrees/<name>'s) env files
bun run worktree:destroy <name> [--force]                      # --force: destroy despite uncommitted or untracked changes
```

Each worktree owns a slot (1–9), recorded in `.worktrees/.slots/<N>` and as `WORKTREE_SLOT=<N>` on the first line of its `.env.local` / `.env.test`: ports from the `@inixiative/config` port registry: the project's base (`bunx @inixiative/config ports <project>`; the main checkout runs on it) plus 10 × the slot (the `PORT`s, `*_URL`s and `VITE_*_URL`s in the root and `apps/*` env files; each app's `PORT` is the registry service named after it, or `http`; each Vite dev server takes its port from its own `VITE_<APP>_URL`), `${PROJECT_NAME}_wt_<N>` / `${PROJECT_NAME}_test_wt_<N>` Postgres databases, MinIO buckets, a Redis logical DB, slot-specific env files synced against the branch's `.env.*.example` (multi-line quoted values included), its own `node_modules`, synced `@inixiative/config` standards/skills, and the gitignored artifacts (route trees, Prisma client, SDK). Create fails fast when Docker/Postgres is down, refuses to fork onto a branch that already exists, warns about worktrees whose branch is merged (including branches checked out in a worktree), reclaims a slot lock whose owner is gone (dead pid, or no pid file and older than 60s; `stat -c`/`stat -f` chosen per platform), counts a registry entry as a claim even before its directory exists and prunes it only when the directory is missing, no lock is held, and it is older than 120s, prints the `worktree:destroy <name> --force` cleanup line on any failure or signal after the worktree exists (and releases the slot before it), reclaims a dead-pid lock and its directory-less registry entry with a notice while skipping a live one, aborts when the database inventory query fails, requires `DATABASE_URL` for both sides unless `--skip-db`, and drops a leftover slot database only when no registered worktree references that slot. Destroy requires a worktree whose git common dir is this repository's `.git` (or a half-created directory whose `.git` file points under this repository's `.git/worktrees/` at a gitdir that is gone; a `.git` file whose gitdir still exists, here or elsewhere, gets a `git worktree repair` hint and nothing is deleted), normalises the name to its on-disk spelling, prints whether the branch is merged into the default branch, refuses a dirty worktree unless `--force`, requires a registered worktree (or a half-created one with a `.git` file — never `.locks`/`.slots`), validates the slot, refuses when the worktree's env files name more than one slot, skips the DB/bucket/Redis cleanup when another worktree shares the slot, and kills every listener on the slot's ports (reporting each pid; a survivor is a warning). Green **ready** means every step landed; yellow **WITH GAPS** lists what to rerun. The `bashMainCheckoutGuard` hook (`.claude/hooks/`, PreToolUse on Bash + SessionStart) enforces two rules. (1) `git worktree add/remove/move/prune` is denied in every session when the target repository's `package.json` has `worktree:create` — use the scripts. A repository without it uses `git worktree` directly; a target the hook cannot resolve is denied, including any command with a `cd` inside `( )`, `$( )` or a loop, or a `popd`. (2) Once this session has worked inside a registered worktree of this repository, a mutating command (`git commit/push/merge/rebase/cherry-pick/revert/am`, `bun add/remove/update`, `bun install <pkg>`, `bun run db:migrate`, `prisma migrate dev`) that would land in the main checkout — on any branch — is denied with the `cd <worktree> && …` form to run instead. A leading `cd`, `git -C`, or `bun --cwd` moves where a command lands; naming the main checkout by its absolute path is an explicit choice and is allowed. Quick reference: `.claude/skills/inixiative-worktrees/SKILL.md`.

---

## Writing New Scripts

**Shell scripts**: Place in `scripts/<category>/`, make executable (`chmod +x`).

**TypeScript scripts**: Can use `bun run scripts/path/to/script.ts` directly.

**Temporary/experimental**: Use `tmp/` directory (gitignored).

---

## AI Workspace

`tmp/AI_WORKSPACE/` is a gitignored staging area for async/overnight AI work.

```
AI_WORKSPACE/
├── {task-name}/
│   ├── TASK.md          # Task description, status, notes
│   ├── files/           # Files mirroring repo structure
│   └── notes/           # Research, drafts, experiments
```

### Workflow

1. Create task folder with TASK.md describing the work
2. AI works on files in `files/` directory (mirrors repo structure)
3. User reviews and copies approved files to repo
4. Delete task folder when done

Use this for larger changes, experiments, or work that needs review before committing.
