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
import {
  difference,
  differenceBy,
  differenceWith,
  groupBy,
  isEqual,
  mapValues,
  uniq,
} from 'lodash-es';
import { fetchMigrationNames, migrationSqlPath, migrationsDir } from './migrations';

const TABLE_DDL_FIELDS = ['checkConstraints', 'expressionIndexes', 'exclusionConstraints'] as const;

type DdlObjectPath = [table: string, field: string, name: string];

/** One object in `prisma/ddl.ts`; its declaration is `null` when a migration drops it. */
type DdlObject = { path: DdlObjectPath; declaration: unknown };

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
  Object.entries(definition?.tables ?? {}).flatMap(([table, fields]) =>
    Object.entries(fields).flatMap(([field, objects]) =>
      Object.entries(objects ?? {}).map(([name, declaration]) => ({
        path: [table, field, name] as DdlObjectPath,
        declaration,
      })),
    ),
  );

const ddlObjectPathKey = (path: DdlObjectPath): string => JSON.stringify(path);

const nestDdlObjectsByPath = (objects: DdlObject[], depth = 0): Record<string, unknown> =>
  mapValues(
    groupBy(objects, ({ path }) => path[depth]),
    (group) => (depth === 2 ? group[0]?.declaration : nestDdlObjectsByPath(group, depth + 1)),
  );

/** The definition `changes` produce together, oldest first; `null` when there are none. */
export const replayDdlChanges = (changes: DdlChange[]): PostgresDdlDefinition | null => {
  const newest = changes.at(-1);
  if (!newest) return null;

  const objects = new Map<string, DdlObject>();
  for (const object of changes.flatMap((change) => change.objects)) {
    const [table, field, name] = object.path;
    if (object.declaration === null) {
      objects.delete(ddlObjectPathKey(object.path));
      continue;
    }
    // Postgres lets an exclusion share its name with neither a check nor an index of its table.
    for (const other of TABLE_DDL_FIELDS)
      if (other !== field && [field, other].includes('exclusionConstraints'))
        objects.delete(ddlObjectPathKey([table, other, name]));
    objects.set(ddlObjectPathKey(object.path), object);
  }
  const { namespace, schema } = newest;
  const extensions = uniq(changes.flatMap((change) => change.extensions));
  return {
    namespace,
    schema,
    extensions,
    tables: nestDdlObjectsByPath([...objects.values()]),
  } as PostgresDdlDefinition;
};

/** What turns the `migrated` definition into `definition`. An extension is only ever added. */
export const ddlChangeSince = (
  migrated: PostgresDdlDefinition | null,
  definition: PostgresDdlDefinition,
): DdlChange => {
  const migratedObjects = objectsOf(migrated);
  const declaredObjects = objectsOf(definition);
  const { namespace, schema, extensions = [] } = definition;
  const dropped = differenceBy(migratedObjects, declaredObjects, ({ path }) =>
    ddlObjectPathKey(path),
  );
  return {
    namespace,
    schema,
    extensions: difference(extensions, migrated?.extensions ?? []),
    objects: [
      ...dropped.map(({ path }) => ({ path, declaration: null })),
      ...differenceWith(declaredObjects, migratedObjects, isEqual),
    ],
  };
};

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
  const content = JSON.stringify(
    ddlChangeSince(migrated, JSON.parse(JSON.stringify(ddl.definition))),
    null,
    2,
  );
  const { before, after } = ddl.migrationSqlParts(
    replayDdlChanges([...saved, JSON.parse(content)]),
  );
  if (before || after)
    throw new Error('prisma/ddl.ts holds managed DDL that ddl.change.json cannot record.');

  writeFileSync(migrationSqlPath(migration), ddl.composeMigrationSql(migrated, prismaSql));
  writeFileSync(ddlChangePath(migration), `${content}\n`);
};
