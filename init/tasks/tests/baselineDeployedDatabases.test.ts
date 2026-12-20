import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ddlDefinitionPath } from '../../../packages/db/scripts/ddlDefinition';
import { fetchMigrationNames, migrationsDir } from '../../../packages/db/scripts/migrations';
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
  replayed: `launch_replayed_${suffix}`,
  changed: `launch_changed_${suffix}`,
  noSqlNeeded: `launch_no_sql_needed_${suffix}`,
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
const admin = new Bun.SQL(adminUrl);

const createBaseline = () =>
  execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:baseline'], { encoding: 'utf-8' });

const dbDeploy = (url: string) =>
  execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:deploy'], {
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: url },
  });

const dbMigrate = async (url: string, name: string) => {
  const output: string[] = [];
  // `prisma migrate dev` refuses to run without a terminal.
  const migrate = Bun.spawn(['bun', 'run', '--cwd', 'packages/db', 'db:migrate', '--name', name], {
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
  const { unrecorded, ...created } = databaseNames;
  for (const name of Object.values(created)) await admin.unsafe(`CREATE DATABASE "${name}"`);
  await execFileAsync('bun', ['run', '--cwd', 'packages/db', 'db:push'], {
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: databaseUrl('pushed') },
  });
  await admin.unsafe(`CREATE DATABASE "${unrecorded}" TEMPLATE "${databaseNames.pushed}"`);
}, 60_000);

afterAll(async () => {
  for (const name of Object.values(databaseNames)) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await admin.close();
  if (!migrationsExisted) {
    rmSync(migrationsDir, { recursive: true, force: true });
    rmSync(ddlDefinitionPath, { force: true });
  }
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

    expect(existsSync(join(migrationsDir, '0_init/migration.sql'))).toBe(true);
    expect(await appliedMigrations(databaseUrl('pushed'))).toEqual(['0_init']);

    const deploy = await dbDeploy(databaseUrl('pushed'));
    expect(deploy.stdout).toContain('No pending migrations to apply');
  }, 60_000);

  test('a database created after launch builds from the baseline', async () => {
    await createBaseline();
    const deploy = await dbDeploy(databaseUrl('fresh'));
    expect(deploy.stdout).toContain('All migrations have been successfully applied');

    // Proves 0_init/migration.sql is self-contained without runPrisma.ts pre-installing extensions (shadow DB replay).
    const rawDeploy = await prisma(['migrate', 'deploy'], databaseUrl('replayed'));
    expect(rawDeploy.stdout).toContain('All migrations have been successfully applied');

    for (const url of [databaseUrl('fresh'), databaseUrl('replayed')]) {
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
          url,
        ),
      ).resolves.toBeDefined();
    }
  }, 60_000);

  test('a managed DDL change after launch lands in the next migration and applies', async () => {
    await createBaseline();
    await dbDeploy(databaseUrl('changed'));
    const definition = readFileSync(ddlDefinitionPath, 'utf8');
    const createdMigration = () =>
      fetchMigrationNames().find((name) => name.endsWith('_add_extensions'));

    try {
      // As if the baseline had been written before ddl.ts declared its extensions.
      writeFileSync(
        ddlDefinitionPath,
        JSON.stringify({ ...JSON.parse(definition), extensions: [] }),
      );
      await dbMigrate(databaseUrl('changed'), 'add_extensions');

      const migration = createdMigration();
      expect(readFileSync(join(migrationsDir, `${migration}/migration.sql`), 'utf8')).toContain(
        'CREATE EXTENSION IF NOT EXISTS "pg_trgm"',
      );
      expect(readFileSync(ddlDefinitionPath, 'utf8')).toBe(definition);
      expect(await appliedMigrations(databaseUrl('changed'))).toEqual(['0_init', `${migration}`]);
    } finally {
      const migration = createdMigration();
      if (migration) rmSync(join(migrationsDir, migration), { recursive: true });
      writeFileSync(ddlDefinitionPath, definition);
    }
  }, 120_000);

  test('a ddl.ts change that needs no SQL creates no migration', async () => {
    await createBaseline();
    await dbDeploy(databaseUrl('noSqlNeeded'));
    const definition = readFileSync(ddlDefinitionPath, 'utf8');
    const saved = JSON.parse(definition);

    try {
      // An extension ddl.ts no longer declares stays installed.
      const extensions = [...saved.extensions, 'citext'];
      writeFileSync(ddlDefinitionPath, JSON.stringify({ ...saved, extensions }));
      await dbMigrate(databaseUrl('noSqlNeeded'), 'nothing_to_do');
      expect(fetchMigrationNames()).toEqual(['0_init']);
    } finally {
      writeFileSync(ddlDefinitionPath, definition);
    }
  }, 120_000);
});
