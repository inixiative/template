/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { isRawWhereLeaf } from '@template/db';
import { isEmpty, map, omit, pickBy, size } from 'lodash-es';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

export type OperatorClauses = {
  fieldValue?: BracketQueryRecord;
  clauses: Record<string, unknown>[];
};

export const operatorClauses = (
  key: string,
  field: FieldEntry,
  operators: BracketQueryRecord,
): OperatorClauses => {
  // why: a raw-where leaf fills a field's whole filter object, so it cannot sit beside other operators.
  const rawWhereLeaves = pickBy(operators, (operand) => isRawWhereLeaf(operand));
  const leafClauses = map(rawWhereLeaves, (leaf) => ({ [key]: leaf }));
  const fieldValue: BracketQueryRecord = omit(operators, Object.keys(rawWhereLeaves));
  if (leafClauses.length && isEmpty(omit(fieldValue, 'mode'))) return { clauses: leafClauses };

  // why: Prisma rejects a NULL member inside `in` (`String | Null` array), so pull NULL out
  // into an OR clause for `in` alone and AND any sibling operators separately so NULL rows
  // cannot bypass them.
  if (Array.isArray(fieldValue.in) && fieldValue.in.includes(null)) {
    const modeEntry = fieldValue.mode !== undefined ? { mode: fieldValue.mode } : {};
    const otherOperators = omit(fieldValue, ['in', 'mode']);
    const listOrNull = {
      OR: [
        { [key]: { in: fieldValue.in.filter((item) => item !== null), ...modeEntry } },
        { [key]: null },
      ],
    };
    if (isEmpty(otherOperators)) return { clauses: [...leafClauses, listOrNull] };
    return {
      clauses: [...leafClauses, listOrNull, { [key]: { ...otherOperators, ...modeEntry } }],
    };
  }

  // why: Prisma 7 list filters (*NullableListFilter) accept at most one operator per object,
  // so split multi-operator list filters into ANDed single-operator clauses on the same node.
  if (field.isList && size(fieldValue) > 1) {
    return {
      clauses: [...leafClauses, ...map(fieldValue, (opVal, op) => ({ [key]: { [op]: opVal } }))],
    };
  }

  return { fieldValue, clauses: leafClauses };
};
