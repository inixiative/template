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
import { difference, differenceBy, differenceWith, isEqual, setWith, uniq, unset } from 'lodash-es';
import { fetchMigrationNames, migrationSqlPath, migrationsDir } from './migrations';

/** One object in `prisma/ddl.ts`, at `[table, kind, name]`; `null` when a migration drops it. */
type DdlObject = { path: string[]; declaration: unknown };

/** What one migration changed in the managed DDL, saved in that migration's folder. */
type DdlChange = {
  namespace: string;
  schema?: string;
  extensions: string[];
  objects: DdlObject[];
};

export const ddlChangePath = (migration: string): string =>
  join(migrationsDir, migration, 'ddl.change.json');

const objectsOf = (definition: PostgresDdlDefinition | null): DdlObject[] =>
  Object.entries(definition?.tables ?? {}).flatMap(([table, kinds]) =>
    Object.entries(kinds).flatMap(([kind, objects]) =>
      Object.entries(objects ?? {}).map(([name, declaration]) => ({
        path: [table, kind, name],
        declaration,
      })),
    ),
  );

/** The definition `changes` produce together, oldest first; `null` when there are none. */
export const replayDdlChanges = (changes: DdlChange[]): PostgresDdlDefinition | null => {
  const newest = changes.at(-1);
  if (!newest) return null;

  const tables = {};
  for (const { path, declaration } of changes.flatMap((change) => change.objects)) {
    if (declaration === null) unset(tables, path);
    else setWith(tables, path, declaration, Object);
  }
  const { namespace, schema } = newest;
  const extensions = uniq(changes.flatMap((change) => change.extensions));
  return { namespace, schema, extensions, tables };
};

/** What turns the `migrated` definition into `definition`. An extension is only ever added. */
export const ddlChangeSince = (
  migrated: PostgresDdlDefinition | null,
  definition: PostgresDdlDefinition,
): DdlChange => {
  const before = objectsOf(migrated);
  const after = objectsOf(definition);
  const { namespace, schema, extensions = [] } = definition;
  const dropped = differenceBy(before, after, ({ path }) => JSON.stringify(path));
  return {
    namespace,
    schema,
    extensions: difference(extensions, migrated?.extensions ?? []),
    objects: [
      ...dropped.map(({ path }) => ({ path, declaration: null })),
      ...differenceWith(after, before, isEqual),
    ],
  };
};

/**
 * The managed DDL the migrations produce together. Replaying each migration's own change keeps it
 * right when branches merge and when an unapplied migration is deleted.
 */
export const fetchMigratedDdlDefinition = (): PostgresDdlDefinition | null =>
  replayDdlChanges(
    fetchMigrationNames()
      .map(ddlChangePath)
      .filter((path) => existsSync(path))
      .map((path) => JSON.parse(readFileSync(path, 'utf8'))),
  );

/** Write `migration.sql` from Prisma's SQL plus the managed DDL that changed, and save the change. */
export const writeMigrationWithDdl = (migration: string, prismaSql: string): void => {
  const migrated = fetchMigratedDdlDefinition();
  const change = ddlChangeSince(migrated, ddl.definition);
  writeFileSync(migrationSqlPath(migration), ddl.composeMigrationSql(migrated, prismaSql));
  writeFileSync(ddlChangePath(migration), `${JSON.stringify(change, null, 2)}\n`);
};
