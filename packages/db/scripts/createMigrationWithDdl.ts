/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { readFileSync } from 'node:fs';
import { writeMigrationWithDdl } from './ddlChange';
import { fetchMigrationNames, migrationSqlPath } from './migrations';
import { spawnPrismaCli } from './spawnPrismaCli';

/**
 * Create a migration without applying it, so the managed DDL that changed can join Prisma's SQL
 * first. Returns Prisma's exit code.
 */
export const createMigrationWithDdl = (
  args: readonly string[],
  argsIncludeCreateOnly: boolean,
): number => {
  const existing = fetchMigrationNames();
  const exitCode = spawnPrismaCli(argsIncludeCreateOnly ? args : [...args, '--create-only']);
  if (exitCode !== 0) return exitCode;

  const created = fetchMigrationNames().find((name) => !existing.includes(name));
  if (!created) throw new Error('prisma/ddl.ts changed, but Prisma created no migration for it.');

  const prismaSql = readFileSync(migrationSqlPath(created), 'utf8');
  writeMigrationWithDdl(created, prismaSql);
  return 0;
};
