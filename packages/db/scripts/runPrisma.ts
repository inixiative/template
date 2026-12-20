/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { readFileSync } from 'node:fs';
import { constants as osConstants } from 'node:os';
import { join } from 'node:path';
import type { SqlConnection } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { Client } from 'pg';
import { fetchSavedDdlDefinition, writeMigrationWithDdl } from './ddlDefinition';
import { fetchMigrationNames, migrationsDir } from './migrations';

const packageRoot = join(import.meta.dirname, '..');

const SUPPORTED_SUBCOMMANDS = new Set(['db push', 'migrate deploy', 'migrate dev']);
const VALUE_FLAGS = new Set([
  '--config',
  '--schema',
  '--url',
  '-n',
  '--name',
  '--applied',
  '--rolled-back',
]);

export type ParsedPrismaArgs = {
  readonly isHelpOrVersion: boolean;
  readonly subcommand: string;
  readonly urlOverride: string | null;
  readonly createOnly: boolean;
  readonly forceReset: boolean;
};

export const parsePrismaArgs = (args: readonly string[]): ParsedPrismaArgs => {
  if (args.length === 0) {
    return {
      isHelpOrVersion: true,
      subcommand: '',
      urlOverride: null,
      createOnly: false,
      forceReset: false,
    };
  }

  let isHelpOrVersion = false;
  let urlOverride: string | null = null;
  let createOnly = false;
  let forceReset = false;
  const positionals: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === undefined) continue;
    if (arg === '--') break;

    if (arg === '-h' || arg === '--help' || arg === '-v' || arg === '--version') {
      isHelpOrVersion = true;
      continue;
    }
    if (arg === '--create-only') {
      createOnly = true;
      continue;
    }
    if (arg === '--force-reset') {
      forceReset = true;
      continue;
    }
    if (arg.startsWith('--url=')) {
      urlOverride = arg.slice('--url='.length);
      continue;
    }
    if (arg === '--url') {
      urlOverride = args[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (VALUE_FLAGS.has(arg)) {
      i += 1;
      continue;
    }
    if (arg.startsWith('-')) continue;

    if (positionals.length < 2) positionals.push(arg);
  }

  return {
    isHelpOrVersion,
    subcommand: positionals.join(' '),
    urlOverride,
    createOnly,
    forceReset,
  };
};

export const databaseUrlOrThrow = (urlOverride: string | null = null): string => {
  const url = urlOverride || process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required. Run commands via: bun run with <env> api <command>');
  }
  return url;
};

export const exitCodeFromSpawn = (result: {
  readonly exitCode: number | null;
  readonly signalCode?: string | number | null;
}): number => {
  if (result.exitCode !== null) return result.exitCode;
  if (typeof result.signalCode === 'number') return 128 + result.signalCode;
  if (result.signalCode) {
    const signalNumber = (osConstants.signals as Record<string, number | undefined>)[
      result.signalCode
    ];
    if (typeof signalNumber === 'number') return 128 + signalNumber;
  }
  return 1;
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

const spawnPrismaCli = (args: readonly string[]): number =>
  exitCodeFromSpawn(
    Bun.spawnSync(['bun', 'run', 'prisma', ...args], {
      cwd: packageRoot,
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    }),
  );

// Prisma writes the migration without applying it, so the managed DDL can join it first.
const createMigrationWithDdl = (args: readonly string[], createOnly: boolean): number => {
  const existing = fetchMigrationNames();
  const exitCode = spawnPrismaCli(createOnly ? args : [...args, '--create-only']);
  if (exitCode !== 0) return exitCode;

  const created = fetchMigrationNames().find((name) => !existing.includes(name));
  if (!created) throw new Error('prisma/ddl.ts changed, but Prisma created no migration for it.');

  const prismaSql = readFileSync(join(migrationsDir, created, 'migration.sql'), 'utf8');
  writeMigrationWithDdl(created, prismaSql);
  return 0;
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const parsed = parsePrismaArgs(args);

  if (parsed.isHelpOrVersion) {
    process.exit(spawnPrismaCli(args));
  }

  if (!SUPPORTED_SUBCOMMANDS.has(parsed.subcommand)) {
    throw new Error(
      `Unsupported Prisma subcommand '${parsed.subcommand || '(none)'}' for runPrisma.ts. Supported: db push, migrate deploy, migrate dev.`,
    );
  }

  if (parsed.subcommand === 'db push' && parsed.forceReset) {
    throw new Error(
      'db push --force-reset drops the public schema (and pg_trgm) inside Prisma before creating indexes. Reset locally via `bun run reset:db` instead.',
    );
  }

  const databaseUrl = databaseUrlOrThrow(parsed.urlOverride);
  // Only for `db push`: committed migrations create their own extensions, and the check after them proves it.
  if (parsed.subcommand === 'db push') {
    await withDdlConnection(databaseUrl, (connection) => ddl.ensureExtensions(connection));
  }

  if (parsed.subcommand === 'migrate dev') {
    const { before, after } = ddl.migrationSqlParts(fetchSavedDdlDefinition());
    if (before || after) {
      const createExitCode = createMigrationWithDdl(args, parsed.createOnly);
      if (createExitCode !== 0 || parsed.createOnly) process.exit(createExitCode);
    }
  }

  const exitCode = spawnPrismaCli(args);
  if (exitCode !== 0) process.exit(exitCode);

  if (parsed.subcommand === 'db push') {
    await withDdlConnection(databaseUrl, async (connection) => {
      await ddl.sync(connection, { replaceChanged: true, prune: true });
      await ddl.verifyOrThrow(connection);
    });
  } else if (
    parsed.subcommand === 'migrate deploy' ||
    (parsed.subcommand === 'migrate dev' && !parsed.createOnly)
  ) {
    await verifyDdlOrThrow(databaseUrl);
  }
}
