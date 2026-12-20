/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { defineDdl, type PostgresDdlDefinition } from '@inixiative/prisma-ddl/postgresql';
import {
  difference,
  differenceBy,
  differenceWith,
  groupBy,
  isEqual,
  mapValues,
  uniq,
} from 'lodash-es';

type DdlObjectPath = [table: string, field: string, name: string];

/** One object in `prisma/ddl.ts`; its declaration is `null` when a migration drops it. */
type DdlObject = { path: DdlObjectPath; declaration: unknown };

/** What one migration changed in the managed DDL, saved in that migration's folder. */
export type DdlChange = {
  namespace: string;
  schema?: string;
  extensions: string[];
  objects: DdlObject[];
};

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

/**
 * The other fields whose object of the same name goes too. Postgres gives an exclusion one name with
 * a check and an index of its table, and `DROP CONSTRAINT` takes whichever constraint has the name.
 */
const fieldsSharingName = (field: string, dropped: boolean): string[] => {
  if (field === 'expressionIndexes') return dropped ? [] : ['exclusionConstraints'];
  if (field === 'checkConstraints') return ['exclusionConstraints'];
  return dropped ? ['checkConstraints'] : ['checkConstraints', 'expressionIndexes'];
};

/** The definition `changes` produce together, oldest first; `null` when there are none. */
export const replayDdlChanges = (changes: DdlChange[]): PostgresDdlDefinition | null => {
  const newest = changes.at(-1);
  if (!newest) return null;

  const objects = new Map<string, DdlObject>();
  for (const object of changes.flatMap((change) => change.objects)) {
    const [table, field, name] = object.path;
    const dropped = object.declaration === null;
    for (const other of fieldsSharingName(field, dropped))
      objects.delete(ddlObjectPathKey([table, other, name]));
    if (dropped) objects.delete(ddlObjectPathKey(object.path));
    else objects.set(ddlObjectPathKey(object.path), object);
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

// The library decides, as it does when it writes the SQL: a default spelled out is no change.
const isUnchanged = (next: DdlObject, previous: DdlObject): boolean => {
  if (!isEqual(next.path, previous.path)) return false;
  const [table, field, name] = next.path;
  const define = (declaration: unknown) =>
    defineDdl({ namespace: 'compare', tables: { [table]: { [field]: { [name]: declaration } } } });
  const { before, after } = define(next.declaration).migrationSqlParts(
    define(previous.declaration).definition,
  );
  return !before && !after;
};

/** What turns the `migrated` definition into `definition`. An extension is only ever added. */
export const ddlChangeSince = (
  migrated: PostgresDdlDefinition | null,
  definition: PostgresDdlDefinition,
): DdlChange => {
  const migratedObjects = objectsOf(migrated);
  const declaredObjects = objectsOf(definition);
  const { namespace, schema } = definition;
  // As the library reads them: it trims a name before it compares or installs it.
  const { extensions } = defineDdl({ namespace: 'compare', extensions: definition.extensions });
  const dropped = differenceBy(migratedObjects, declaredObjects, ({ path }) =>
    ddlObjectPathKey(path),
  );
  return {
    namespace,
    schema,
    extensions: difference(extensions, migrated?.extensions ?? []),
    objects: [
      ...dropped.map(({ path }) => ({ path, declaration: null })),
      ...differenceWith(declaredObjects, migratedObjects, isUnchanged),
    ],
  };
};
