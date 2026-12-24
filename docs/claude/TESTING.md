# Testing

<!-- toc:start -->

## Contents

- [Running Tests](#running-tests)
  - [Order](#order)
  - [Concurrency](#concurrency)
  - [Timeout](#timeout)
  - [Real Redis](#real-redis)
  - [Environment Composition](#environment-composition)
- [Test Structure](#test-structure)
  - [Basic Test](#basic-test)
- [Factories](#factories)
  - [build vs create](#build-vs-create)
  - [Serialization for API/UI-Shaped Assertions](#serialization-for-apiui-shaped-assertions)
  - [Basic Usage](#basic-usage)
  - [Triggering Optional Dependencies](#triggering-optional-dependencies)
  - [Context Keys](#context-keys)
  - [Reusing Entities](#reusing-entities)
  - [Unique Data with nextFactorySequenceNumber](#unique-data-with-nextfactorysequencenumber)
  - [TypedBuildResult (Type Safety)](#typedbuildresult-type-safety)
  - [FK Auto-Inference](#fk-auto-inference)
  - [Composite Foreign Keys](#composite-foreign-keys)
  - [Factory Data the Rules Expect](#factory-data-the-rules-expect)
  - [Entitlements in Tests](#entitlements-in-tests)
  - [Hooks in tests](#hooks-in-tests)
  - [Cleanup](#cleanup)
  - [Test Data Patterns](#test-data-patterns)
- [VCR (external services)](#vcr-external-services)
- [Test App](#test-app)
- [Request Helpers](#request-helpers)
- [Frontend Testing (happy-dom)](#frontend-testing-happy-dom)

<!-- toc:end -->


---

## Running Tests

```bash
bun test                          # Run all (from root)
bun run --cwd apps/api test        # Run API tests only
bun run --cwd packages/db test     # Run DB package tests only
```

### Order

Every suite runs in random order (`randomize = true` under `[test]` in each workspace's `bunfig.toml`): Bun shuffles the test files and the tests inside each file, and prints the seed it used (`--seed=3777827461`). A test may not rely on another test or another file having run first. To replay a failing run, pass its seed: `bun run --cwd apps/api test --seed=3777827461`.

Three things keep a test independent of what ran before it:

- **Rows:** seed in `beforeEach`, clean in `afterEach` ([Cleanup](#cleanup)).
- **Database hooks:** every API test runs with the hooks production registers, restored around each test. A test registers only a hook of its own, and removes it ([Hooks in tests](#hooks-in-tests)).
- **Everything else that outlives a test** (spies, env overrides, timers, cached keys): restore it in the test that changed it.

### Concurrency

DB-backed tests must run with `--max-concurrency=1` to prevent cross-file interference. Every test process tracks the tables it writes in one shared set (see [Cleanup](#cleanup)); concurrent file execution would let `cleanupTouchedTables` from one file clear tables another file is still using.

One API test run per database: `apps/api/tests/globalSetup.ts` takes a Postgres advisory lock (`pg_try_advisory_lock`) on a dedicated connection before it truncates, and holds it until the process exits. A second run against the same slot database fails at once with `another test run is using <database>`.

```json
"test": "bun run --cwd ../.. with test api bun --no-env-file scripts/test/runBunTest.ts --max-concurrency=1"
```

### Timeout

Each test may run for 30 seconds. Bun ignores `timeout` in `bunfig.toml` (checked on Bun 1.4.4), so the limit is a flag, and one file adds it: `scripts/test/timedBunTestArgs.ts`. Every test script runs `bun --no-env-file scripts/test/runBunTest.ts <bun test args>` instead of `bun test`, and the API shard runner (`scripts/test/runApiSharded.ts`) uses the same flags. A new test script goes through `runBunTest.ts` too.

Every test that takes 5 seconds or more is logged, so slow tests can be tracked over time. The same flags ask Bun for a JUnit report; after the run, `scripts/test/recordSlowTests.ts` prints those tests and appends one line per test to `tmp/test-timings/slow-tests.jsonl`, with the time, branch, commit and the machine's load average. The log is gitignored and kept per worktree.

Why 30 seconds: on 2026-12-21, full checks failed three times on a loaded machine (1–3% of the CPU idle) because Bun's default limit is 5 seconds. Every failure came from a test running past that limit; the later foreign-key and deadlock errors came from cleanup deleting rows under tests that had already timed out. A test that really hangs still fails, after 30 seconds.

### Real Redis

Tests use the in-memory Redis mock, so one process stands in for every instance. Behaviour that
only exists across processes (shared counters, one subscriber per instance) runs through
`startWsCluster` (`apps/api/tests/wsInstance/`): it starts a throwaway `redis:7-alpine` container
and spawns each instance as its own `bun` process. Those tests need Docker and fail without it.
The container is labelled with the test run's pid; a later run removes any whose run has died, so
an interrupted run leaves nothing behind.

### Environment Composition

Each package's test script uses the `with` script to load environment variables from `.env.test`. When adding a new package with DB-backed tests, follow this pattern: run the tests through `scripts/test/runBunTest.ts` and include `--max-concurrency=1`.

---

## Test Structure

Tests live in `tests/` folder within modules:

```
modules/user/
├── controllers/
├── routes/
└── tests/
    ├── userCreate.test.ts
    ├── userRead.test.ts
    └── userReadMany.test.ts
```

### Basic Test

```typescript
import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestApp } from '#tests/createTestApp';
import { createUser } from '@template/db/test';

describe('userRead', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];

  beforeEach(async () => {
    const harness = createTestApp({ ... });
    fetch = harness.fetch;
  });

  it('returns user', async () => {
    const { entity: user } = await createUser();
    const response = await fetch(get(`/api/v1/user/${user.id}`));
    expect(response.status).toBe(200);
  });
});
```

---

## Factories

Located in `packages/db/src/test/factories/`.

**Every model has a factory, and every test row is made with one.** A model gets its factory when the model is added; if you find one without, adding it is part of your change. `everyFactory.test.ts` fails while any model lacks one. A test never writes a row through the client (`db.<model>.create`); `scripts/ci/rules/no-direct-prisma-in-tests.sh` fails a changed test file that does.

Why: the dependency inference depends on it. A factory infers a dependency from every foreign-key relation on its model and builds it from the target model's factory, so a model without a factory breaks every factory that points at it (see [FK Auto-Inference](#fk-auto-inference)). The factories are also the one place that knows how to make a valid row: they reuse what the context already holds and record the touched tables for cleanup, which a raw create skips.

### build vs create

```typescript
import { buildUser, createUser } from '@template/db/test';

// build - in-memory only, no database reads or writes
const { entity: user } = await buildUser();

// create - persists to database (for integration tests)
const { entity: user } = await createUser();
```

Both have same signature: `(overrides?, context?) => Promise<{ entity, context }>`

When a record receives ancestor owner keys from another owner, pass the matching built parent.
For example, `buildToken({ ownerModel: 'Integration' }, { integration })`
takes its organization and user keys from that integration. A bare integration
ID cannot supply those keys. Missing or mismatched parents fail the build.
For two different parents of the same kind, pass the built rows directly on
their relations, such as `sourceIntegration` and `targetIntegration` on an
inquiry. A direct parent applies to its own relation. Persisted factories
still resolve the authoritative row, including tombstones.

To reject even a caught database read, run the in-memory tests in a separate
process from `packages/db` with
`bun test --preload ./src/test/forbidDatabase.ts src/test/buildWithoutDatabase.test.ts src/test/factory.test.ts src/test/dependencyInference.test.ts`.

### Serialization for API/UI-Shaped Assertions

Factory entities include a runtime `__serialize()` helper that converts `Date` fields to ISO strings (recursively).

Use it when asserting against API/SDK-shaped types (which use string timestamps):

```typescript
const { entity } = await buildOrganization({ id: 'org-1', name: 'Test Org' });
const organization = entity.__serialize();

store.getState().tenant.setViewedRecords({ organization });
```

This keeps cross-system factory usage while matching frontend/API type contracts.

When a factory override provides a non-null Date for a nullable field, inferred serialization reflects that narrowing:

```typescript
const { entity } = await buildOrganization({
  deletedAt: new Date('2024-01-01T00:00:00.000Z'),
});

const organization = entity.__serialize();
// organization.deletedAt is inferred as string here (not string | null)
```

### Basic Usage

```typescript
import { createUser, createOrganization, createOrganizationUser } from '@template/db/test';

// Simple
const { entity: user } = await createUser();

// With overrides
const { entity: user } = await createUser({ name: 'Test' });

// With context (reuse related entities)
const { entity: organization } = await createOrganization();
const { entity: organizationUser } = await createOrganizationUser(
  { role: 'admin' },
  { organization }
);
```

### Triggering Optional Dependencies

Some models have optional FKs. Pass an empty object `{}` to trigger creation:

```typescript
import { createToken } from '@template/db/test';

// Token has optional organizationUser FK
// By default, it won't create one

// Pass {} to trigger creation of the optional dependency
const { entity: token, context } = await createToken({
  organizationUser: {}  // Creates OrganizationUser (and its User + Organization)
});

context.organizationUser  // Now exists
context.user              // Also created
context.organization      // Also created
```

An optional relation is not built by default, but its target model's factory is still required: the engine resolves it for every relation before deciding whether to build it.

### Context Keys

Context uses **camelCase** accessor names (matching `AccessorNames` from `@template/db`):

```typescript
const { entity, context } = await createOrganizationUser();
context.user          // The user (auto-created dependency)
context.organization  // The organization (auto-created dependency)
```

### Reusing Entities

Pass existing entities or entire context to reuse them:

```typescript
// Pass individual entities
const { entity: organization } = await createOrganization();
const { entity: organizationUser } = await createOrganizationUser({}, { organization });

// Or pass entire context from previous factory
const { context } = await createOrganizationUser();
const { entity: session } = await createSession({}, context);
// Session reuses the user from context
```

### Unique Data with nextFactorySequenceNumber

Use `nextFactorySequenceNumber()` for unique values in tests:

```typescript
import { nextFactorySequenceNumber } from '@template/db/test';

const seq = nextFactorySequenceNumber();  // Returns incrementing number
const email = `user-${seq}@test.com`;  // Guaranteed unique

// Factories use this internally for default values
```

A factory default for a column in a unique key (`@unique`, `@@unique`, `@id`) carries the sequence as well as faker's randomness: `` `${faker.word.noun()}-${nextFactorySequenceNumber()}` ``. Faker alone collides by chance once a test makes enough rows, and the failure shows up as a red main, not in the PR that wrote the factory. `Math.random()` and the clock are the same risk, and the check judges them as faker randomness. A value from `crypto` (`randomBytes(24)`) is wide enough on its own: the rule is about collisions, not about values that replay under a seed. A key the factory fills with a constant, a NULL or a uuid is fine. `packages/db/src/test/everyFactory.test.ts` (every factory against the unique keys) reads every unique key from the generated map and fails on a default that changes with faker's seed but not with the sequence. While it samples the defaults, `Math.random` and the clock run from faker under the sample's seed, so only `crypto` stays outside it. It skips foreign keys, which come from the dependency, and constant keys, which fail on the second row every time instead of by chance. A part the defaults leave out is judged as a created row holds it: the column's default (a generated one, like a uuid, is distinct per row, so the key is skipped), or, for a required column with no default, the caller's value, the same in every row a test makes, so the key's other parts must carry the sequence. Only a nullable column stays NULL.

### TypedBuildResult (Type Safety)

When writing custom factories, use `TypedBuildResult` for type-safe context:

```typescript
import type { TypedBuildResult } from '@template/db/test';

// Declares that OrganizationUser factory always creates User and Organization
type Result = TypedBuildResult<'OrganizationUser', ['User', 'Organization']>;

// Now context.user and context.organization are guaranteed non-null
const { entity, context }: Result = await createOrganizationUser();
context.user;         // User (not User | undefined)
context.organization; // Organization (not Organization | undefined)
```

### FK Auto-Inference

Factories auto-infer dependencies from FK field names using `{modelName}Id` pattern:

| FK Field | Inferred Model | Works? |
|----------|----------------|--------|
| `userId` | `User` | ✓ |
| `organizationId` | `Organization` | ✓ |
| `createdById` | `CreatedBy` | ✗ (no model) |
| `subscriptionId` | `Subscription` | ✗ (ambiguous) |

For non-standard FKs, add manual factory logic or use context.

### Composite Foreign Keys

For models with composite FKs (multiple fields pointing to one dependency), use an object format:

```typescript
// In factory definition
dependencies: {
  organizationUser: {
    modelName: 'OrganizationUser',
    foreignKey: { organizationId: 'organizationId', userId: 'userId' },
    required: true,
  },
}
```

Format: `{ targetField: sourceField }` means:
- Read `targetField` FROM the dependency
- Set `sourceField` ON the model being created

Example: SpaceUser requires OrganizationUser via composite FK:

```typescript
// Factory copies organizationId and userId from OrganizationUser to SpaceUser
foreignKey: { organizationId: 'organizationId', userId: 'userId' }
```

Compare to simple FK:
```typescript
// Simple: just sets webhookSubscriptionId from dependency's id
foreignKey: 'webhookSubscriptionId'
```

### Factory Data the Rules Expect

Every API test runs with every production hook ([Hooks in tests](#hooks-in-tests)), so a row a test writes passes the same hooks and rules (`apps/api/src/hooks/rules/registry.ts`) as a row production writes:

- **Members:** every `OrganizationUser` and `SpaceUser` holds its self-grant as an `Entitlement` row, which the `memberSelfGrant` hook writes after create. Expect it among a member's rows: `toEntitlementInput(memberSelfGrant('db:OrganizationUser', member))` beside `heldEntitlements`.
- **Integrations and tokens:** a delegate that is not `full` may have no role and no entitlement rows; it is not refused and holds nothing. `createIntegration` defaults to `role: 'viewer'`; a test that wants an integration with entitlements only passes `role: null` with its entitlements. A `full` delegate keeps no role, and writing `full` tombstones its rows (`fullDelegate`).
- **Users:** every user gets an email contact, first in its email list (`userEmailContact`).
- **Soft-delete models:** `delete` and `deleteMany` are refused (`preventHardDelete`). Remove a row the way production does, with `deletedAt`.
- **Foreign keys:** an update drops a change to a foreign key, `id` or `createdAt` (`immutableFields`, with its overrides in `apps/api/src/hooks/immutableFields/registry.ts`).
- **Cron jobs:** a `CronJob` write syncs its BullMQ scheduler, which the Redis mock cannot run. A file that writes one calls `useRealJobsQueue()` from `#tests/utils/realJobsQueue` at its top level: it connects the real queue before each test and tears it down after, and returns a getter for the queue (`jobs().realQueue`, `jobs().schedulerOf(jobId)`).
- **Audit:** an audited model's create writes its audit row.

### Entitlements in Tests

`createToken`, `createIntegration`, `createOrganizationUser` and `createSpaceUser` take an `entitlements` option: a list of `EntitlementInput` rows, written targeted at the new row (`storeEntitlements`, `packages/db/src/test/factories/entitlementFactory.ts`). Like any factory, it skips the grant check; the writer's own rules are tested through the routes. `createEntitlement` builds a single row. `entry(resource, [anchorResource, id, path?], actions)` (`apps/api/tests/utils/entitlementInputFor.ts`) builds an input from the library's words. In `apps/api/tests/utils/entitlements.ts`: `heldEntitlements(target)` reads the rows a target holds as inputs (`entitlementRowToInput`), `entitlementIds(target, inputs)` finds the rows storing them, and `grantEntitlements` / `revokeEntitlements` / `changeEntitlements` call the `POST` / `DELETE` `…/:id/entitlements` routes.

### Hooks in tests

The hook registry is one per test process. `apps/api/tests/globalSetup.ts` fills it with `registerHooks()` (`apps/api/src/hooks/index.ts`), the same set the API, the worker and the seed script register, and restores it before and after every test. So:

- **Tests do not register production hooks.** They are already on, all of them, in every API test.
- **A test-only hook is registered in the test that needs it** (or the file's `beforeEach`), never at import time or in `beforeAll`: the registry is restored around every test, so anything registered earlier is gone by the first one.

```typescript
registerDbHook('test:failRotation', 'User', HookTiming.before, [DbAction.update], failRotation);
try {
  expect((await changePassword(jwt, body)).status).toBe(500);
} finally {
  unregisterDbHook('test:failRotation');
}
```

- **A test that proves behaviour production's hooks forbid lifts that one hook by name**, in the test or its `describe`'s `beforeEach`, with a line saying why when the test's name does not: `unregisterDbHook('preventHardDelete')` in a test of what a hard delete leaves behind. The next test gets it back.
- `scripts/ci/rules/tests-registering-db-hooks-clear-them.sh` fails a test file that registers hooks and never clears them, or registers at import time.

Outside the API (`packages/db`), there is no production set: a test file registers the hooks it needs in `beforeEach` and clears them with `clearHookRegistry()` in `afterEach`.

Why every API test runs with every production hook: a test that registers only the hooks it thinks it needs writes rows production would refuse or rewrite, and passes for the wrong reason. [TEST-002](../../tickets/archived/TEST-002-hook-registration-in-tests.md) first settled on each file registering and clearing its own hooks; registering the production set around every test replaced that once the failures it exposed were fixed.

### Cleanup

Tests are DB-backed: they write real rows through the real client with the factories, and reset with `cleanupTouchedTables`. Mocks stay minimal.

```typescript
import { cleanupTouchedTables } from '@template/db/test';

afterEach(async () => {
  await cleanupTouchedTables(db);
});
```

- **The tracker is always on.** `packages/db/src/client.ts` calls `registerTestTracker()` when the client loads; in a test environment it records every table a create/update/upsert/delete touches (outside test it's a no-op). Never call `registerTestTracker()` in a test file: `scripts/lint/check-test-tracker-registration.sh` fails it.
- **`cleanupTouchedTables(db)` empties those tables** and resets the set (`packages/db/src/test/testTracker.ts`). It bypasses the soft-delete scope, so soft-deleted rows go too.
- **Cleanup is per test by default.** Seed in `beforeEach` and clean in `afterEach`, so no test sees another test's rows and the order they run in does not matter. A `beforeAll` seed would be deleted by the first test's cleanup.
- **A file may keep its rows until it ends.** Call `keepRowsUntilEndOfFile()` (`@template/db/test/keepRowsUntilEndOfFile`) at the top of the file, before any other `afterAll`: every `cleanupTouchedTables(db)` in that file, the suite's and the file's own, does nothing, and one cleanup runs when the file ends. Use it when every test builds on the same expensive setup: build that once and share it. Why: in Kingdom's conversation admission tests, building one paired Foundry for the file instead of one per test took the file from 30 s to 21 s. Later tests see earlier tests' rows, so a test that expects an empty table, counts or lists everything under the shared rows, or changes them (revokes, disables, deletes) builds its own. Only rows are kept: a file that flushes Redis per test loses the shared setup's tokens and cached state. An `afterAll` registered before the call that throws skips the end-of-file cleanup, and later files then keep their rows too.
- **The API suite also cleans after every test on its own** (`apps/api/tests/globalSetup.ts`), so a test that writes rows through a shared fixture is covered even when its file has no cleanup.
- **Never delete rows by hand** (`delete`/`deleteMany`/`TRUNCATE`/`DELETE FROM`) in an after hook: `scripts/lint/check-test-hand-cleanup.sh` fails it. A hand delete either duplicates the cleanup or hides a write the tracker missed; fix the blind spot instead. Ruling: [DB-004](../../tickets/DB-004-test-tracker-always-on.md).

### Test Data Patterns

**Always Use Factories:**

```typescript
// ✅ CORRECT - Use factory with minimal overrides
import { createAuthProvider } from '@template/db/test';
await createAuthProvider({ encryptedSecretsKeyVersion: 2 });

// ❌ WRONG - Manual db.create() with data objects
await db.authProvider.create({
  data: {
    organizationId: organizationId(org.id),
    type: 'OAUTH',
    provider: 'test',
    name: 'Test',
    enabled: true,
    config: {},
    encryptedSecrets: '...',
    encryptedSecretsMetadata: { ... },
    encryptedSecretsKeyVersion: 2,
  },
});
```

**Factory Dependencies Are Auto-Inferred:**

```typescript
// ✅ CORRECT - Dependencies inferred from schema
const authProviderFactory = registerFactory('AuthProvider', {
  defaults: () => ({
    type: AuthProviderType.OAUTH,
    provider: 'google',
    // ... other defaults
  }),
  // No dependencies object needed - organizationId auto-inferred
});

// ❌ WRONG - Manually specifying inferred dependencies
const authProviderFactory = registerFactory('AuthProvider', {
  defaults: () => ({ ... }),
  dependencies: {
    organization: {  // Unnecessary - auto-inferred from organizationId FK
      modelName: 'Organization',
      foreignKey: { id: 'organizationId' },
      required: true,
    },
  },
});
```

**Adding a Factory:**

1. Add `<model>Factory.ts` in `packages/db/src/test/factories/` with `registerFactory`, following the pattern below.
2. Export it from `packages/db/src/test/factories/index.ts`.
3. Use it in tests with minimal overrides.

**Factory Creation Pattern:**

```typescript
// packages/db/src/test/factories/modelFactory.ts
import { faker } from '@faker-js/faker';
import { registerFactory } from '@template/db/test/factory';

const modelFactory = registerFactory('Model', {
  defaults: () => ({
    name: faker.company.name(),
    enabled: true,
    // Only required fields with sensible defaults
  }),
  // Only add dependencies object for:
  // - Composite FKs (organizationId + userId)
  // - Optional dependencies needing custom behavior
  // - Non-standard FK patterns (createdById, etc.)
});

export const buildModel = modelFactory.build;
export const createModel = modelFactory.create;
```

---

## VCR (external services)

Tests never call a live provider. External service clients use `@inixiative/vcr` directly (`createVcrRecorder`, `createVcrFetch`, `createScrubber`, `fetchCliVersion`, `fetchHttpVersion`, `assertCassettesFresh`):

```typescript
import { createVcrRecorder } from '@inixiative/vcr';

readonly vcr = createVcrRecorder(FIXTURES_DIR, { service: 'resend', version: () => '…', sanitizers });

send(options) {
  if (process.env.NODE_ENV !== 'test') return this.__send(options);
  return this.vcr.capture('send', () => this.__send(options));
}
```

- Outside tests (`NODE_ENV !== 'test'`), clients call straight through without touching cassettes (`init/api/github.ts` uses `captureInTest` in `init/api/capture.ts`; init's `@inixiative/infra` clients use `recordedSend`).
- In tests, queue a cassette per call (`client.vcr.queue('send', 'accepted')`), clear with `clearQueues()`, and assert exhaustion with `isQueueEmpty()`. Mode resolves via `VCR_MODE` (`replay` by default — fails closed on missing cassettes without hitting the network; `auto` records missing cassettes; `record` re-records live and holds back structural drift to `*.pending.json`).
- A recorded `status >= 400` replays as a thrown error.
- Per-method sanitizers (`{ keys, transform, isArray, binaryExtension }`) and `@inixiative/vcr`'s built-in scrubber redact secrets, headers, URL credentials, and emails before writing, and `assertScrubbed` gates every cassette write.
- For HTTP clients that take a `fetch` implementation, pass a `VcrRecorder` to `createVcrFetch` for request-matched HTTP record/replay. An `@inixiative/api-client` client takes it as its `send`: init's `recordedSend(recorder)` (`init/api/recordedSend.ts`) is `createVcrFetch(recorder, 'http')` in tests, so each request replays the next `http.<operation key>.<case>.json` cassette (`docs/claude/INIT_SCRIPT_PATTERNS.md` §17).

Used by `packages/email` (Resend, Bouncer), `init/api/github.ts`, and init's Infisical, Railway, Vercel and PlanetScale clients.

## Test App

```typescript
import { createTestApp } from '#tests/createTestApp';

const harness = createTestApp({
  mockUser: user,                    // Authenticated as this user
  mockOrganizationUsers: [orgUser],  // User's org memberships
  mockSpaceUsers: [spaceUser],       // User's space memberships
  mount: [(app) => app.route('/api/v1/user', userRouter)],
});

const { fetch, db } = harness;
```

If `mockUser.platformRole === 'superadmin'`, the test harness automatically calls `permix.setSuperadmin(true)`, enabling the superadmin bypass on all permission checks. Use this to test `resolve` on admin-targeted inquiries or any route that requires superadmin.

---

## Request Helpers

```typescript
import { get, post, patch, del, json } from '#tests/utils/request';

// GET
const response = await fetch(get('/api/v1/users'));

// POST with body
const response = await fetch(post('/api/v1/users', { name: 'Test' }));

// PATCH
const response = await fetch(patch(`/api/v1/users/${id}`, { name: 'Updated' }));

// DELETE
const response = await fetch(del(`/api/v1/users/${id}`));

// Parse response
const { data } = await json<User>(response);
const { data, pagination } = await json<User[]>(response);
```

---

## Frontend Testing (happy-dom)

Frontend packages use `@happy-dom/global-registrator` for DOM testing. Each package/app has its own preload:

- `packages/ui/bunfig.toml` → `src/test/setup.ts` then `src/test/preload.ts`
- `apps/web/bunfig.toml` → `src/test/setup.ts`
- `apps/admin/bunfig.toml` → `src/test/setup.ts`
- `apps/superadmin/bunfig.toml` → `src/test/setup.ts`

**Important:** Tests must run from the package directory (bun reads `bunfig.toml` from CWD):

```bash
# Correct — preload activates:
cd packages/ui && bun run test

# Also correct — via root scripts:
bun run test:fe

# WRONG — preload not found, DOM tests fail:
bun test packages/ui/src
```

The `setup.ts` file must ONLY call `GlobalRegistrator.register()`. Do not import `@testing-library/react` or other libs — ES module imports are hoisted and those libs evaluate before the DOM exists.

### SDK-backed UI pages

The second UI preload blocks Prisma connections and registers the bundled icons after the DOM exists. Build the signed-in person with `buildActor`, `buildActorInOrganization` or `buildActorInSpace` from `packages/ui/src/test`; they use the in-memory factories.

Use `withPage` when a test needs the router, hydrated permissions or SDK requests. Pass the actor, URL and expected HTTP handlers. The helper supplies the current user and uses the app's own query client with retries off. It fails the test on an unexpected request or a render crash, even if the page hides the error, and restores shared state on exit. Run these scenarios serially.

The callback receives `queryClient` and `routes`. Assign to `routes` to change an endpoint partway through, for example to make a list that loaded once start failing.

Test a link from a page inside an organization or space, and assert its whole `navigate` call. On a personal page there is no `org` or `space` to lose, so a link that drops them still passes.

Use `jsonResponse<OperationResponse>(body)` with the generated SDK type for successful JSON responses. For a list, wrap the rows in `paginatedBody` with the page size the page asks for.

```ts
jsonResponse<OrganizationReadManyUsersResponse>(
  paginatedBody([member], { page: 2, pageSize: 10, total: 11 }),
)
```

Assert the request the UI sends. Leave authorization decisions, filtering and persistence to API tests.
