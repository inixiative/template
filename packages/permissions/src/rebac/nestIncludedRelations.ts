/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { relationsOf } from '@inixiative/field-map';
import { makeHydrator, type Row } from '@inixiative/permissions';
import { prismaMap } from '@template/db/generated/prismaMap';
import { type ModelName, resourceOfModel } from '@template/db/utils/modelNames';
import { isMatch } from 'lodash-es';

/** Link only the to-one rows shipped with this record. The permissions hydrator owns the walk,
 * including composite keys. A missing row stays missing, even if another result includes it. */
export const nestIncludedRelations = async <T extends Row>(model: ModelName, record: T) => {
  const relations = relationsOf(prismaMap, model);
  const included = new Map<string, Row[]>();
  for (const { field, targetModel, foreignKey } of relations) {
    const row = record[field];
    if (!foreignKey || !row || typeof row !== 'object' || Array.isArray(row)) continue;
    const resource = resourceOfModel(targetModel);
    const rows = included.get(resource) ?? [];
    rows.push(row as Row);
    included.set(resource, rows);
  }
  const { hydrate } = makeHydrator({
    mapName: 'db',
    fieldMap: prismaMap,
    loadMany: async (resource, wheres) =>
      wheres.map((where) => included.get(resource)?.find((row) => isMatch(row, where)) ?? null),
  });
  const nested = await hydrate(resourceOfModel(model), record);
  // The hydrator removes unresolved relations. Keep the API's explicit nulls so the UI
  // never substitutes the current user's context for a missing party.
  for (const { field, foreignKey } of relations) {
    if (foreignKey && field in record && (record[field] === null || !(field in nested)))
      nested[field] = null;
  }
  return nested as T;
};
