/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { readFileSync } from 'node:fs';
import { uniq } from 'lodash-es';
import { fetchMigrationNames, migrationSqlPath } from './migrations';
import { spawnPrismaCli } from './spawnPrismaCli';
import { writeMigrationWithDdl } from './writeMigrationWithDdl';

/**
 * Have Prisma create a migration, and add the managed DDL that changed. It is not applied: under
 * `--create-only` Prisma also writes steps it would refuse to run, for a person to read first.
 * Returns Prisma's exit code.
 */
export const createMigrationWithDdl = (flags: string[]): number => {
  const existing = fetchMigrationNames();
  const exitCode = spawnPrismaCli(['migrate', 'dev', ...uniq([...flags, '--create-only'])]);
  if (exitCode !== 0) return exitCode;

  const created = fetchMigrationNames().find((name) => !existing.includes(name));
  if (!created) throw new Error('prisma/ddl.ts changed, but Prisma created no migration for it.');

  writeMigrationWithDdl(created, readFileSync(migrationSqlPath(created), 'utf8'));
  console.log(
    `Added the prisma/ddl.ts changes to prisma/migrations/${created}. Read it, then run db:migrate again to apply it.`,
  );
  return 0;
};
