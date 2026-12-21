/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { readFileSync } from 'node:fs';
import type { SqlConnection } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { Client } from 'pg';
import { createDatabaseIfMissing } from './createDatabaseIfMissing';
import { createMigrationWithDdl } from './createMigrationWithDdl';
import { fetchMigrationNames, migrationSqlPath } from './migrations';
import { parsePrismaArgs } from './parsePrismaArgs';
import { spawnPrismaCli } from './spawnPrismaCli';

export const databaseUrlOrThrow = (): string => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required. Run commands via: bun run with <env> api <command>');
  }
  return url;
};

const withDdlConnection = async <T>(
  databaseUrl: string,
  fn: (connection: SqlConnection) => Promise<T>,
): Promise<T> => {
  const client = new Client({ connectionString: databaseUrl });
  // why: pg.Client emits 'error' on socket drop in addition to rejecting queries; prevent uncaught EventEmitter crashes
  client.on('error', () => {});
  await client.connect();
  try {
    return await fn({
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(sql: string) =>
        (await client.query<Row>(sql)).rows,
      execute: async (sql: string) => {
        await client.query(sql);
      },
    });
  } finally {
    await client.end();
  }
};

export const verifyDdlOrThrow = (databaseUrl: string): Promise<void> =>
  withDdlConnection(databaseUrl, (connection) => ddl.verifyOrThrow(connection));

const fetchAppliedMigrationNames = async (connection: SqlConnection): Promise<string[]> => {
  const [table] = await connection.query<{ found: boolean }>(
    `SELECT to_regclass('_prisma_migrations') IS NOT NULL AS found`,
  );
  if (!table?.found) return [];
  const rows = await connection.query<{ migration_name: string }>(
    'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
  );
  return rows.map((row) => row.migration_name);
};

// An empty database is left alone, so the check after deploy proves the migrations carry everything.
const prebuildPendingIndexesConcurrently = (databaseUrl: string): Promise<void> =>
  withDdlConnection(databaseUrl, async (connection) => {
    const applied = await fetchAppliedMigrationNames(connection);
    const pending = fetchMigrationNames().filter((name) => !applied.includes(name));
    if (!applied.length || !pending.length) return;
    const { created, repaired } = await ddl.prebuildConcurrentPrismaIndexes(
      connection,
      pending.map((name) => readFileSync(migrationSqlPath(name), 'utf8')),
    );
    for (const index of [...created, ...repaired]) console.log(`Built ${index} concurrently.`);
  });

if (import.meta.main) {
  const { command, flags, createOnly } = parsePrismaArgs(process.argv.slice(2));
  const databaseUrl = databaseUrlOrThrow();

  // Only for `db push`: committed migrations create their own extensions, and the check after them proves it.
  if (command === 'db push') {
    await createDatabaseIfMissing(databaseUrl);
    await withDdlConnection(databaseUrl, (connection) => ddl.ensureExtensions(connection));
  }

  if (command === 'migrate dev') {
    const { exitCode, created } = createMigrationWithDdl(flags, createOnly);
    if (exitCode !== 0 || created || createOnly) process.exit(exitCode);
  }

  if (command === 'migrate deploy') await prebuildPendingIndexesConcurrently(databaseUrl);

  const exitCode = spawnPrismaCli([...command.split(' '), ...flags]);
  if (exitCode !== 0) process.exit(exitCode);

  if (command === 'db push') {
    await withDdlConnection(databaseUrl, async (connection) => {
      await ddl.sync(connection, { replaceChanged: true, prune: true });
      await ddl.verifyOrThrow(connection);
    });
  } else if (!createOnly) {
    await verifyDdlOrThrow(databaseUrl);
  }
}
