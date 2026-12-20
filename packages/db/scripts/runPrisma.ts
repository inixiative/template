/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { SqlConnection } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { Client } from 'pg';
import { createDatabaseIfMissing } from './createDatabaseIfMissing';
import { createMigrationWithDdl } from './createMigrationWithDdl';
import { parsePrismaArgs } from './parsePrismaArgs';
import { spawnPrismaCli } from './spawnPrismaCli';
import { fetchMigratedDdlDefinition } from './writeMigrationWithDdl';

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

if (import.meta.main) {
  const { command, flags, createOnly } = parsePrismaArgs(process.argv.slice(2));
  const databaseUrl = databaseUrlOrThrow();

  // Only for `db push`: committed migrations create their own extensions, and the check after them proves it.
  if (command === 'db push') {
    await createDatabaseIfMissing(databaseUrl);
    await withDdlConnection(databaseUrl, (connection) => ddl.ensureExtensions(connection));
  }

  if (command === 'migrate dev') {
    const { before, after } = ddl.migrationSqlParts(fetchMigratedDdlDefinition());
    if (before || after) process.exit(createMigrationWithDdl(flags));
  }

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
