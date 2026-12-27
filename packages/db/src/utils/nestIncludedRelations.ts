/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphicAxisOfRelation } from '@template/db/registries/polymorphicAxisOfRelation';
import type { PolymorphicModel } from '@template/db/registries/polymorphicSchemaTypes';
import type { ModelName } from '@template/db/utils/modelNames';
import { type ModelRelation, relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { castArray } from '@template/shared/utils/castArray';
import { groupBy, isPlainObject } from 'es-toolkit';

type Row = Record<string, unknown>;

const references = (row: Row, key: Readonly<Record<string, string>>, target: Row) =>
  Object.entries(key).every(
    ([targetField, localField]) =>
      row[localField] != null && row[localField] === target[targetField],
  );

// A requester can own the target token. Equal IDs must not link opposite parties.
const relationsByParty = (model: PolymorphicModel) =>
  Object.values(
    groupBy(
      relationsOfModel(model),
      ({ field, targetModel, foreignKey }) =>
        polymorphicAxisOfRelation(model, targetModel, Object.values(foreignKey ?? {}))?.field ??
        field,
    ),
  );

// Copy each included row once so linking siblings builds deeper paths without recursion.
const nestOnParty = (record: Row, relations: ModelRelation[]) => {
  const included: { model: ModelName; row: Row }[] = [];
  for (const { field, targetModel, foreignKey } of relations) {
    const value = record[field];
    if (!foreignKey || !isPlainObject(value)) continue;
    const row = { ...(value as Row) };
    if (!references(record, foreignKey, row)) {
      record[field] = null;
      continue;
    }
    record[field] = row;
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
};

/** Nest included to-one relations within each polymorphic record and preserve the input shape.
 * Include all join columns. A missing or mismatched key makes that relation null. */
export const nestIncludedRelations = <T extends Row | readonly Row[]>(
  model: PolymorphicModel,
  input: T,
): T => {
  const parties = relationsByParty(model);
  const nested = castArray<Row>(input).map((row) => {
    const copy = { ...row };
    for (const party of parties) nestOnParty(copy, party);
    return copy;
  });
  return (Array.isArray(input) ? nested : nested[0]) as T;
};
