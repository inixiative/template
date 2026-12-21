import '#/config/env';
import { afterEach, beforeEach } from 'bun:test';
import { clearHookRegistry, db, redisClient, redisNamespace } from '@template/db';
import { BINDABLE_OWNER_MODELS } from '@template/db/registries/polymorphicAxisPointsAt';
import { cleanupTouchedTables } from '@template/db/test';
import { resetEnvOverrides } from '@template/shared/utils';
import { SQL } from 'bun';
import { registerHooks } from '#/hooks';
import { tenantPermissionRulesCacheKey } from '#/lib/prisma/admittedRecords/fetchTenantPermissionRulesRows';

// Global backstop: clear any env overrides a test registered (setEnvOverride / withEnv)
// so nothing leaks into the next file in the single-process worker.
afterEach(resetEnvOverrides);

// Production's hooks, restored on both sides of a test so one a test adds or lifts never reaches the next.
const restoreProductionHooks = () => {
  clearHookRegistry();
  registerHooks();
};
restoreProductionHooks();
beforeEach(restoreProductionHooks);

// Rate-limit windows are keyed by client IP and last a real minute, so they would leak too.
const clearRateLimitWindows = async () => {
  const redis = redisClient();
  const keys = await redis.keys(`${redisNamespace.limit}:*`);
  if (keys.length) await redis.del(...keys);
};
afterEach(clearRateLimitWindows);

const clearTenantPermissionRulesCache = async () => {
  const redis = redisClient();
  const keys = BINDABLE_OWNER_MODELS.map(tenantPermissionRulesCacheKey);
  if (keys.length) await redis.del(...keys);
};

// Rows too: a test that reaches the database through a fixture has no cleanup of its own to forget.
afterEach(async () => {
  await cleanupTouchedTables(db);
  await clearTenantPermissionRulesCache();
  restoreProductionHooks();
});

const isTestDatabase = process.env.NODE_ENV === 'test' || process.env.ENVIRONMENT === 'test';

const ONE_TEST_RUN_PER_DATABASE = 219_013;

const holdTestDatabase = async () => {
  const connection = await new SQL({ max: 1 }).reserve();
  const [{ held, database }] = await connection<{ held: boolean; database: string }[]>`
    SELECT pg_try_advisory_lock(${ONE_TEST_RUN_PER_DATABASE}) AS held, current_database() AS database
  `;
  if (!held) throw new Error(`another test run is using ${database}`);
  return connection;
};

const truncateAll = async () => {
  if (!isTestDatabase) return;

  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
    AND tablename NOT LIKE '_prisma%'
  `;

  if (tables.length === 0) return;

  await db.$executeRawUnsafe(`SET session_replication_role = 'replica'`);
  try {
    for (const { tablename } of tables) {
      await db.$executeRawUnsafe(`TRUNCATE TABLE "${tablename}" CASCADE`);
    }
  } finally {
    await db.$executeRawUnsafe(`SET session_replication_role = 'origin'`);
  }
};

const _testDatabaseHold = isTestDatabase ? await holdTestDatabase() : null;
await truncateAll();
await clearTenantPermissionRulesCache();
