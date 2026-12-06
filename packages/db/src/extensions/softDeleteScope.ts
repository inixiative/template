/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type FieldEntry, fieldAtPath, modelOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { hasDeletedAt } from '@template/db/utils/fieldMetadata';
import { type NodeScope, walkWhere } from '@template/db/utils/whereWalker';
import { castArray, mapValues, pickBy } from 'lodash-es';

const BOOLEAN_KEYS = new Set(['AND', 'OR', 'NOT']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Key presence counts even with an `undefined` value — `deletedAt: undefined`
// is the deliberate opt-out (the admin tri-state `all` branch).
const mentionsDeletedAt = (where: unknown): boolean => {
  if (!isPlainObject(where)) return false;
  return Object.entries(where).some(([key, value]) => {
    if (key === 'deletedAt') return true;
    if (!BOOLEAN_KEYS.has(key)) return false;
    return castArray(value).some(mentionsDeletedAt);
  });
};

// A model without its own column has no query-time scope: the soft-delete
// cascade hook keeps column-bearing descendants consistent at write time.
const notDeletedScope = (model: string): Record<string, unknown> | undefined =>
  hasDeletedAt(model) ? { deletedAt: null } : undefined;

const notDeletedAtNode: NodeScope = ({ model }, node) => {
  const notDeleted = notDeletedScope(model);
  return notDeleted && !mentionsDeletedAt(node) ? [notDeleted] : [];
};

export const notDeletedWhere = (
  model: string,
  where: Record<string, unknown>,
): Record<string, unknown> => walkWhere(model, where, notDeletedAtNode);

const listRelationNames = (model: string): Record<string, true> =>
  mapValues(
    pickBy(
      modelOf(prismaMap, model)?.fields ?? {},
      (field: FieldEntry) => field.kind === 'object' && field.isList,
    ),
    () => true as const,
  );

const countSelectOf = (model: string, count: unknown) => {
  if (count === true) return listRelationNames(model);
  if (isPlainObject(count) && isPlainObject(count.select)) return count.select;
  return undefined;
};

const notDeletedCount = (model: string, count: unknown): unknown => {
  const select = countSelectOf(model, count);
  if (!select) return count;
  const scoped = mapValues(select, (value, name) => {
    const field = fieldAtPath(prismaMap, model, name);
    const notDeleted = field ? notDeletedScope(field.type) : undefined;
    if (!value || !field || !notDeleted) return value;
    const entry: Record<string, unknown> =
      value === true ? {} : { ...(value as Record<string, unknown>) };
    entry.where = isPlainObject(entry.where)
      ? notDeletedWhere(field.type, entry.where)
      : notDeleted;
    return entry;
  });
  return { ...(isPlainObject(count) ? count : {}), select: scoped };
};

export const notDeletedIncludes = (
  model: string,
  tree: Record<string, unknown>,
): Record<string, unknown> =>
  mapValues(tree, (value, name) => {
    if (name === '_count') return notDeletedCount(model, value);
    const field = fieldAtPath(prismaMap, model, name);
    if (!value || field?.kind !== 'object') return value;
    const entry: Record<string, unknown> =
      value === true ? {} : { ...(value as Record<string, unknown>) };
    for (const key of ['include', 'select'] as const) {
      if (isPlainObject(entry[key])) entry[key] = notDeletedIncludes(field.type, entry[key]);
    }
    if (field.isList || !field.isRequired) {
      if (isPlainObject(entry.where)) {
        entry.where = notDeletedWhere(field.type, entry.where);
      } else {
        const notDeleted = notDeletedScope(field.type);
        if (notDeleted) entry.where = notDeleted;
      }
    }
    return value === true && Object.keys(entry).length === 0 ? true : entry;
  });
