/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Identifier } from '@inixiative/field-map';
import type { PolymorphicModel } from '@template/db/registries/polymorphicSchemaTypes';
import type { ModelName } from '@template/db/utils/modelNames';
import { type ModelRelation, relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { castArray } from 'lodash-es';

type Row = Record<string, unknown>;

// The map pairs each referenced column with the local column that points to it.
const references = (row: Row, key: Identifier, target: Row): boolean => {
  if (typeof key === 'string') return row[key] != null && row[key] === target[key];
  return Object.entries(key).every(
    ([targetField, localField]) =>
      row[localField] != null && row[localField] === target[targetField],
  );
};

// Copy each included row once so linking siblings builds deeper paths without recursion.
const nestOnRow = (record: Row, relations: ModelRelation[]): Row => {
  const result: Row = { ...record };
  const included: { model: ModelName; row: Row }[] = [];
  for (const { field, targetModel, foreignKey } of relations) {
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
  return result;
};

/** Nest included to-one relations within each polymorphic record and preserve the input shape.
 * Include all join columns. A missing or mismatched key makes that relation null. */
export const nestIncludedRelations = <T extends Row | readonly Row[]>(
  model: PolymorphicModel,
  input: T,
): T => {
  const relations = relationsOfModel(model);
  const nested = castArray<Row>(input).map((row) => nestOnRow(row, relations));
  return (Array.isArray(input) ? nested : nested[0]) as T;
};
