/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PostgresDdlDefinition } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { fetchMigrationNames, migrationsDir } from './migrations';

/** `prisma/ddl.ts` as of `migration`. It sits in the migration's folder, so deleting one deletes both. */
const ddlDefinitionPath = (migration: string): string =>
  join(migrationsDir, migration, 'ddl.definition.json');

/** The definition the newest migration with managed DDL was written for, or `null` when none has any. */
export const fetchSavedDdlDefinition = (): PostgresDdlDefinition | null => {
  const path = fetchMigrationNames().map(ddlDefinitionPath).findLast(existsSync);
  return path ? JSON.parse(readFileSync(path, 'utf8')) : null;
};

/** Write `migration.sql` from Prisma's SQL plus the managed DDL that changed, and save its definition. */
export const writeMigrationWithDdl = (migration: string, prismaSql: string): void => {
  const sql = ddl.composeMigrationSql(fetchSavedDdlDefinition(), prismaSql);
  writeFileSync(join(migrationsDir, migration, 'migration.sql'), sql);
  writeFileSync(ddlDefinitionPath(migration), `${JSON.stringify(ddl.definition, null, 2)}\n`);
};
