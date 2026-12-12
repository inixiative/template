/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Identifier } from '@inixiative/field-map';
import type { ModelName } from '@template/db/utils/modelNames';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';

type Row = Record<string, unknown>;

// The map pairs each referenced column with the local column that points to it.
const references = (row: Row, key: Identifier, target: Row): boolean => {
  if (typeof key === 'string') return row[key] != null && row[key] === target[key];
  return Object.entries(key).every(
    ([targetField, localField]) =>
      row[localField] != null && row[localField] === target[targetField],
  );
};

/** Nest the to-one relations included side by side on one record. Each row is copied
 * once, so linking siblings also builds deeper paths without a recursive walk.
 * Include all join columns. A missing or mismatched key makes that relation null. */
export const nestIncludedRelations = <T extends Row>(model: ModelName, record: T): T => {
  const result: Row = { ...record };
  const included: { model: ModelName; row: Row }[] = [];
  for (const { field, targetModel, foreignKey } of relationsOfModel(model)) {
    const value = record[field];
    if (!foreignKey || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const row: Row = { ...value };
    if (!references(record, foreignKey, row)) {
      result[field] = null;
      continue;
    }
    result[field] = row;
    included.push({ model: targetModel, row });
  }

  for (const { model, row } of included) {
    for (const { field, targetModel, foreignKey } of relationsOfModel(model)) {
      if (!foreignKey || Object.hasOwn(row, field)) continue;
      const match = included.find(
        (candidate) =>
          candidate.model === targetModel &&
          candidate.row !== row &&
          references(row, foreignKey, candidate.row),
      );
      if (match) row[field] = match.row;
    }
  }
  return result as T;
};
