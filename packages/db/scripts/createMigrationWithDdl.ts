/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { ddl } from '@template/db/prisma/ddl';
import { uniq } from 'lodash-es';
import { fetchMigrationNames, migrationSqlPath } from './migrations';
import { spawnPrismaCli } from './spawnPrismaCli';
import { fetchMigratedDdlDefinition, writeMigrationWithDdl } from './writeMigrationWithDdl';

const hasNoStatements = (sql: string): boolean => !sql.replace(/--.*$/gm, '').trim();

/**
 * Have Prisma create a migration and compose it with the managed DDL, so every migration records its
 * DDL change and builds Prisma's indexes on existing tables concurrently. It is not applied: under
 * `--create-only` Prisma also writes steps it would refuse to run, for a person to read first. Without
 * `--create-only`, a migration with nothing in it is deleted and `created` is null.
 */
export const createMigrationWithDdl = (
  flags: string[],
  createOnly: boolean,
): { exitCode: number; created: string | null } => {
  const existing = fetchMigrationNames();
  const exitCode = spawnPrismaCli(['migrate', 'dev', ...uniq([...flags, '--create-only'])]);
  const created = fetchMigrationNames().find((name) => !existing.includes(name)) ?? null;
  if (exitCode !== 0 || !created) return { exitCode, created };

  const prismaSql = readFileSync(migrationSqlPath(created), 'utf8');
  const { before, after } = ddl.migrationSqlParts(fetchMigratedDdlDefinition(created));
  if (!createOnly && hasNoStatements(prismaSql) && !before && !after) {
    rmSync(dirname(migrationSqlPath(created)), { recursive: true });
    console.log(
      `Nothing new to migrate; deleted the empty ${created} and applying pending migrations.`,
    );
    return { exitCode, created: null };
  }

  writeMigrationWithDdl(created, prismaSql);
  console.log(
    `Wrote prisma/migrations/${created} with the managed DDL. Read it, then run db:migrate again to apply it.`,
  );
  return { exitCode, created };
};
