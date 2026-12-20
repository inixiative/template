/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { PostgresDdlDefinition } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { type DdlChange, ddlChangeSince, replayDdlChanges } from './ddlChange';
import { ddlChangePath, fetchMigrationNames, migrationSqlPath } from './migrations';

const fetchSavedDdlChanges = (): DdlChange[] =>
  fetchMigrationNames()
    .map(ddlChangePath)
    .filter((path) => existsSync(path))
    .map((path) => JSON.parse(readFileSync(path, 'utf8')));

/**
 * The managed DDL the migrations produce together. Replaying each migration's own change keeps it
 * right when branches merge and when an unapplied migration is deleted.
 */
export const fetchMigratedDdlDefinition = (): PostgresDdlDefinition | null =>
  replayDdlChanges(fetchSavedDdlChanges());

/** Write `migration.sql` from Prisma's SQL plus the managed DDL that changed, and save the change. */
export const writeMigrationWithDdl = (migration: string, prismaSql: string): void => {
  const saved = fetchSavedDdlChanges();
  const migrated = replayDdlChanges(saved);
  // As JSON, the form a saved change is compared in: an option set to `undefined` is no change.
  const change = ddlChangeSince(migrated, JSON.parse(JSON.stringify(ddl.definition)));
  const { before, after } = ddl.migrationSqlParts(replayDdlChanges([...saved, change]));
  if (before || after)
    throw new Error('prisma/ddl.ts holds managed DDL that ddl.change.json cannot record.');

  writeFileSync(migrationSqlPath(migration), ddl.composeMigrationSql(migrated, prismaSql));
  writeFileSync(ddlChangePath(migration), `${JSON.stringify(change, null, 2)}\n`);
};
