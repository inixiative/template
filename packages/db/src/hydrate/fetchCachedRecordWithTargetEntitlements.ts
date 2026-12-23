/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses infrastructure:redis
 */

import { type Identifier, separatedKey } from '@inixiative/field-map';
import { toLensSelect } from '@inixiative/json-rules';
import { declaredListsOf, lensesAtListItem } from '@inixiative/permissions';
import { db } from '@template/db/client';
import {
  entitlementTargetModelOf,
  includeTargetEntitlements,
  isEntitlementTargetAccessor,
} from '@template/db/entitlements/targetEntitlements';
import type { HydratedRecord } from '@template/db/hydrate/types';
import { cacheKey, fetchManyThroughCache, fetchThroughCache } from '@template/db/redis';
import { schemaMapWithoutPermissions } from '@template/db/schemaMap';
import { type AccessorName, resourceOfModel } from '@template/db/utils/modelNames';
import { keyBy, mapValues, memoize } from 'es-toolkit';

const DEFAULT_TTL = 60 * 60; // 1 hour

const schemaMap = { ...schemaMapWithoutPermissions, permissions: {} };

const hydrateIncludeOfAccessor = memoize((accessor: AccessorName) => {
  const targetInclude = isEntitlementTargetAccessor(accessor)
    ? includeTargetEntitlements(entitlementTargetModelOf(accessor))
    : undefined;
  const resource = resourceOfModel(accessor);
  const lists = declaredListsOf(schemaMap, resource);
  if (!lists.length) return targetInclude;

  const listIncludes = mapValues(
    keyBy(lists, (key) => key),
    (field) => {
      const lens = lensesAtListItem(schemaMap, resource, field)?.lens;
      if (!lens) throw new Error(`Missing lens for declared list ${resource}.${field}`);
      return toLensSelect(lens);
    },
  );
  return { ...targetInclude, ...listIncludes };
});

const whereOfIdentifier = (identifier: Identifier): Record<string, unknown> =>
  typeof identifier === 'string' ? { id: identifier } : identifier;

const whereOfIdentifiers = (
  wheres: Record<string, unknown>[],
  columns: readonly string[],
): Record<string, unknown> => {
  if (columns.length === 1) {
    const column = columns[0]!;
    return { [column]: { in: wheres.map((where) => where[column]) } };
  }
  return { OR: wheres };
};

const cacheKeyOfLoadedRow = (
  accessor: AccessorName,
  row: HydratedRecord,
  columns: readonly string[],
): string =>
  cacheKey(
    accessor,
    mapValues(
      keyBy(columns, (key) => key),
      (column) => String(row[column]),
    ) as Identifier,
  );

export const fetchCachedRecordWithTargetEntitlements = async <T extends HydratedRecord>(
  accessor: AccessorName,
  identifier: Identifier,
  ttl: number = DEFAULT_TTL,
): Promise<T | null> => {
  const key = cacheKey(accessor, identifier);
  const delegate = db.delegate(accessor);
  const where = whereOfIdentifier(identifier);
  const include = hydrateIncludeOfAccessor(accessor);
  return fetchThroughCache<T | null>(
    key,
    () => delegate.findFirst({ where, include }) as Promise<T | null>,
    ttl,
  );
};

export const fetchCachedRecordsWithTargetEntitlements = async <T extends HydratedRecord>(
  accessor: AccessorName,
  identifiers: readonly Identifier[],
  ttl: number = DEFAULT_TTL,
): Promise<(T | null)[]> => {
  if (identifiers.length === 0) return [];
  const keys = identifiers.map((identifier) => cacheKey(accessor, identifier));
  const whereByKey = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < identifiers.length; i++) {
    whereByKey.set(keys[i]!, whereOfIdentifier(identifiers[i]!));
  }

  const delegate = db.delegate(accessor);
  const include = hydrateIncludeOfAccessor(accessor);

  return fetchManyThroughCache<T>(
    keys,
    async (missedKeys) => {
      const groups = new Map<string, { columns: string[]; wheres: Record<string, unknown>[] }>();
      for (const key of missedKeys) {
        const where = whereByKey.get(key)!;
        const columns = Object.keys(where).sort();
        const signature = separatedKey(...columns);
        let group = groups.get(signature);
        if (!group) {
          group = { columns, wheres: [] };
          groups.set(signature, group);
        }
        group.wheres.push(where);
      }

      const loadedByKey = new Map<string, T>();
      await Promise.all(
        [...groups.values()].map(async ({ columns, wheres }) => {
          const loadedRows = (await delegate.findMany({
            where: whereOfIdentifiers(wheres, columns),
            include,
          })) as T[];
          for (const loadedRow of loadedRows) {
            const rowKey = cacheKeyOfLoadedRow(accessor, loadedRow, columns);
            if (!loadedByKey.has(rowKey)) loadedByKey.set(rowKey, loadedRow);
          }
        }),
      );
      return loadedByKey;
    },
    ttl,
  );
};
