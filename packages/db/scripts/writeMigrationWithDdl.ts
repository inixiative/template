/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { DdlMigrationChange, PostgresDdlDefinition } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { ddlChangePath, fetchMigrationNames, migrationSqlPath } from './migrations';

const fetchSavedDdlChanges = (except?: string): DdlMigrationChange[] =>
  fetchMigrationNames()
    .filter((name) => name !== except)
    .map(ddlChangePath)
    .filter((path) => existsSync(path))
    .map((path) => JSON.parse(readFileSync(path, 'utf8')));

/**
 * The managed DDL the migrations produce together. Replaying each migration's own change keeps it
 * right when branches merge and when an unapplied migration is deleted.
 */
export const fetchMigratedDdlDefinition = (except?: string): PostgresDdlDefinition | null =>
  ddl.replayMigrationChanges(fetchSavedDdlChanges(except));

/** Write `migration.sql` from Prisma's SQL plus the managed DDL that changed, and save the change. */
export const writeMigrationWithDdl = (migration: string, prismaSql: string): void => {
  const previous = fetchMigratedDdlDefinition(migration);
  writeFileSync(migrationSqlPath(migration), ddl.composeMigrationSql(previous, prismaSql));
  writeFileSync(
    ddlChangePath(migration),
    `${JSON.stringify(ddl.migrationChangeSince(previous, prismaSql), null, 2)}\n`,
  );
};
