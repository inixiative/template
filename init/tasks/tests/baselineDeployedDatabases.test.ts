import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { difference } from 'lodash-es';
import ddl from '../../../packages/db/prisma-ddl.config';
import {
  BASELINE_MIGRATION,
  ddlChangePath,
  fetchMigrationNames,
  migrationSqlPath,
  migrationsDir,
} from '../../../packages/db/scripts/migrations';
import { execFileAsync } from '../../utils/exec';

const repoRoot = join(import.meta.dirname, '../../..');

const testDatabaseUrl = (): string => {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const composed = Bun.spawnSync(
    [
      'bash',
      'scripts/deployment/with-env.sh',
      'test',
      'api',
      'bash',
      '-c',
      'printf %s "$DATABASE_URL"',
    ],
    { cwd: repoRoot, stdout: 'pipe', stderr: 'pipe' },
  );
  const url = composed.stdout.toString();
  if (!url) throw new Error('No test DATABASE_URL: .env.test is missing or with-env.sh failed');
  return url;
};

const adminUrl = testDatabaseUrl();

const suffix = Date.now().toString(36);
// Tests run in any order, so each reads and writes its own databases.
const databaseNames = {
  pushed: `launch_pushed_${suffix}`,
  unrecorded: `launch_unrecorded_${suffix}`,
  empty: `launch_empty_${suffix}`,
  fresh: `launch_fresh_${suffix}`,
  changed: `launch_changed_${suffix}`,
  noSqlNeeded: `launch_no_sql_needed_${suffix}`,
  indexedLater: `launch_indexed_later_${suffix}`,
};
const databaseUrl = (name: keyof typeof databaseNames) => {
  const url = new URL(adminUrl);
  url.pathname = `/${databaseNames[name]}`;
  return url.toString();
};
let deployedDatabases: Record<string, keyof typeof databaseNames> = {};

mock.module('../../api/fetchSecretOrThrow', () => ({
  fetchSecretOrThrow: async (_key: string, options: { environment: string }) =>
    databaseUrl(deployedDatabases[options.environment] ?? 'empty'),
}));

const { baselineDeployedDatabases } = await import('../baselineDeployedDatabases');

const migrationsExisted = existsSync(migrationsDir);
const baselineChangePath = ddlChangePath(BASELINE_MIGRATION);
const admin = new Bun.SQL(adminUrl);

const createBaseline = () =>
  execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:baseline'], { encoding: 'utf-8' });

const dbDeploy = (url: string) =>
  execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:deploy'], {
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: url },
  });

const dbMigrate = async (url: string, name: string, ...flags: string[]) => {
  const output: string[] = [];
  // `prisma migrate dev` refuses to run without a terminal.
  const migrate = Bun.spawn(['bun', 'run', 'db:migrate', '--name', name, ...flags], {
    cwd: repoRoot,
    env: { ...process.env, DATABASE_URL: url },
    terminal: { data: (_terminal, data) => void output.push(Buffer.from(data).toString()) },
  });
  if ((await migrate.exited) !== 0) throw new Error(output.join(''));
};

const prisma = (args: string[], url: string) =>
  execFileAsync('bun', ['run', '--cwd', 'packages/db', 'prisma', ...args], {
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: url },
  });

const appliedMigrations = async (url: string) => {
  const db = new Bun.SQL(url);
  try {
    const rows = await db`SELECT migration_name FROM _prisma_migrations`;
    return rows.map((row: { migration_name: string }) => row.migration_name);
  } finally {
    await db.close();
  }
};

const config = (stagingEnabled: boolean) => ({
  features: { staging: { enabled: stagingEnabled } },
  infisical: { projectId: 'test-project' },
});

beforeAll(async () => {
  // `db push` creates `pushed`, and `unrecorded` is a copy of it.
  const { pushed, unrecorded, ...created } = databaseNames;
  for (const name of Object.values(created)) await admin.unsafe(`CREATE DATABASE "${name}"`);
  await execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:push'], {
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: databaseUrl('pushed') },
  });
  await admin.unsafe(`CREATE DATABASE "${unrecorded}" TEMPLATE "${pushed}"`);
}, 60_000);

afterAll(async () => {
  for (const name of Object.values(databaseNames)) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await admin.close();
  if (!migrationsExisted) rmSync(migrationsDir, { recursive: true, force: true });
}, 60_000);

describe('baselineDeployedDatabases', () => {
  test('refuses a deployed database that differs from the schema, and records nothing', async () => {
    deployedDatabases = { prod: 'unrecorded', staging: 'empty' };
    await expect(baselineDeployedDatabases(config(true))).rejects.toThrow(
      'The staging database differs from prisma/schema',
    );
    expect(
      await admin`SELECT 1 FROM pg_database WHERE datname = ${databaseNames.unrecorded}`,
    ).toHaveLength(1);
    await expect(appliedMigrations(databaseUrl('unrecorded'))).rejects.toThrow();
  }, 60_000);

  test('creates 0_init and records it as applied on a pushed database, idempotently', async () => {
    deployedDatabases = { prod: 'pushed' };
    await baselineDeployedDatabases(config(false));
    await baselineDeployedDatabases(config(false));

    expect(existsSync(migrationSqlPath('0_init'))).toBe(true);
    expect(await appliedMigrations(databaseUrl('pushed'))).toEqual(['0_init']);

    const deploy = await dbDeploy(databaseUrl('pushed'));
    expect(deploy.stdout).toContain('No pending migrations to apply');
  }, 60_000);

  test('a database created after launch builds from the baseline', async () => {
    await createBaseline();
    const deploy = await dbDeploy(databaseUrl('fresh'));
    expect(deploy.stdout).toContain('All migrations have been successfully applied');

    await expect(
      prisma(
        [
          'migrate',
          'diff',
          '--from-config-datasource',
          '--to-schema',
          'prisma/schema',
          '--exit-code',
        ],
        databaseUrl('fresh'),
      ),
    ).resolves.toBeDefined();
  }, 60_000);

  // As if the baseline had been written when ddl.ts declared `extensions`.
  const withBaselineExtensions = async (
    extensions: (declared: string[]) => string[],
    fn: () => Promise<void>,
  ) => {
    await createBaseline();
    const existing = fetchMigrationNames();
    const saved = readFileSync(baselineChangePath, 'utf8');
    const change = JSON.parse(saved);
    const content = { ...change, extensions: extensions(change.extensions) };
    writeFileSync(baselineChangePath, JSON.stringify(content));
    try {
      await fn();
    } finally {
      for (const name of difference(fetchMigrationNames(), existing))
        rmSync(join(migrationsDir, name), { recursive: true });
      writeFileSync(baselineChangePath, saved);
    }
  };

  test('refuses a baseline written for an older schema', async () => {
    await createBaseline();
    const path = migrationSqlPath(BASELINE_MIGRATION);
    const sql = readFileSync(path, 'utf8');
    try {
      writeFileSync(path, sql.replace('CREATE TABLE', 'CREATE UNLOGGED TABLE'));
      await expect(createBaseline()).rejects.toThrow('was written for an older schema');
    } finally {
      writeFileSync(path, sql);
    }
  }, 60_000);

  test(
    'refuses a baseline that installs an extension ddl.ts no longer declares',
    () =>
      withBaselineExtensions(
        (declared) => [...declared, 'citext'],
        async () => {
          const path = migrationSqlPath(BASELINE_MIGRATION);
          const sql = readFileSync(path, 'utf8');
          const trigram = 'CREATE EXTENSION IF NOT EXISTS "pg_trgm";';
          const citext = trigram.replace('pg_trgm', 'citext');
          expect(sql).toContain(trigram);
          try {
            // A baseline written when both were declared: only its extension list is stale.
            writeFileSync(path, sql.replace(trigram, `${trigram}\n\n${citext}`));
            await expect(createBaseline()).rejects.toThrow('was written for an older schema');
          } finally {
            writeFileSync(path, sql);
          }
        },
      ),
    60_000,
  );

  test(
    'a managed DDL change after launch lands in the next migration, which the next run applies',
    () =>
      withBaselineExtensions(
        () => [],
        async () => {
          const url = databaseUrl('changed');
          await dbDeploy(url);
          const createExtension = 'CREATE EXTENSION IF NOT EXISTS "pg_trgm"';
          const createdMigration = () => {
            const [, ...created] = fetchMigrationNames();
            expect(created).toHaveLength(1);
            return created[0] as string;
          };

          await dbMigrate(url, 'add_extensions');
          // A migration deleted before it is applied takes its saved DDL change with it.
          rmSync(join(migrationsDir, createdMigration()), { recursive: true });
          await dbMigrate(url, 'add_extensions', '--create-only');

          const sql = readFileSync(migrationSqlPath(createdMigration()), 'utf8');
          expect(sql).toContain(createExtension);
          expect(await appliedMigrations(url)).toEqual(['0_init']);

          await dbMigrate(url, 'nothing_to_add');
          expect(await appliedMigrations(url)).toEqual(['0_init', createdMigration()]);
        },
      ),
    120_000,
  );

  test(
    'a ddl.ts change that needs no SQL creates no migration',
    () =>
      withBaselineExtensions(
        // An extension ddl.ts no longer declares stays installed.
        (declared) => [...declared, 'citext'],
        async () => {
          await dbDeploy(databaseUrl('noSqlNeeded'));
          await dbMigrate(databaseUrl('noSqlNeeded'), 'nothing_to_do');
          expect(fetchMigrationNames()).toEqual(['0_init']);
        },
      ),
    120_000,
  );

  test(
    'deploy builds a new index on an existing table concurrently, and its migration only checks it',
    () =>
      withBaselineExtensions(
        (declared) => declared,
        async () => {
          const url = databaseUrl('indexedLater');
          await dbDeploy(url);
          const migration = '29991231000000_index_existing_table';
          mkdirSync(join(migrationsDir, migration));
          const prismaSql = 'CREATE INDEX "User_emailVerified_idx" ON "User"("emailVerified");\n';
          const previous = ddl.replayMigrationChanges([
            JSON.parse(readFileSync(baselineChangePath, 'utf8')),
          ]);
          writeFileSync(migrationSqlPath(migration), ddl.composeMigrationSql(previous, prismaSql));
          writeFileSync(
            ddlChangePath(migration),
            JSON.stringify(ddl.migrationChangeSince(previous, prismaSql)),
          );
          expect(readFileSync(migrationSqlPath(migration), 'utf8')).toContain(
            'CREATE INDEX IF NOT EXISTS "User_emailVerified_idx"',
          );

          const deploy = await dbDeploy(url);
          expect(deploy.stderr).toContain('built User_emailVerified_idx concurrently.');
          expect(await appliedMigrations(url)).toEqual(['0_init', migration]);
        },
      ),
    120_000,
  );
});
