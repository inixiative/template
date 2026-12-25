/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { compact, uniq, uniqBy, zipObject } from 'es-toolkit';
import { cascadesInto } from '#/hooks/softDeleteCascade/childDeleteAction';
import { type ChildRelation, parentRelations } from '#/hooks/softDeleteCascade/childRelations';

export type CascadeRow = Record<string, unknown>;

type RelationKeys = Pick<ChildRelation, 'fromFields' | 'toFields' | 'arm'>;

export const tupleKey = (row: CascadeRow, fields: readonly string[]): string =>
  JSON.stringify(fields.map((field) => row[field]));

// One predicate for every parent in the batch: `fk IN (...)` for a single-column relation, an OR of
// deduplicated tuples for a composite one. No parent carrying a key means nothing to reach.
export const fkWhere = (
  relation: RelationKeys,
  rows: CascadeRow[],
): Record<string, unknown> | undefined => {
  if (!rows.length) return undefined;
  const [from] = relation.fromFields;
  if (relation.fromFields.length === 1 && from) {
    const keys = uniq(
      rows.map((row) => row[relation.toFields[0] ?? 'id']).filter((key) => key != null),
    );
    return keys.length ? { ...relation.arm, [from]: { in: keys } } : undefined;
  }
  const tuples = uniqBy(
    rows.flatMap((row) => {
      const values = relation.toFields.map((toField) => row[toField]);
      if (values.some((value) => value == null)) return [];
      return [zipObject(relation.fromFields, values)];
    }),
    (tuple) => tupleKey(tuple, relation.fromFields),
  );
  return tuples.length ? andWhere([relation.arm, orWhere(tuples)]) : undefined;
};

export const parentsWhere = (
  model: string,
  rowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Record<string, unknown> | undefined => {
  const clauses = compact(
    parentRelations(model)
      .filter((parent) => cascadesInto(parent.parentModel, model))
      .map((parent) => {
        const parentRows = rowsByModel.get(parent.parentModel);
        return parentRows?.length ? fkWhere(parent, parentRows) : undefined;
      }),
  );
  return clauses.length ? orWhere(clauses) : undefined;
};
