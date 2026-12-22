/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import {
  isRelationOperator,
  TO_MANY_RELATION_OPERATORS,
  TO_ONE_RELATION_OPERATORS,
} from '@template/shared/bracketQuery';
import { isEmpty, mapValues } from 'lodash-es';
import { makeError } from '#/lib/errors';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

export const relationWhere = (
  field: FieldEntry,
  value: BracketQueryValue | undefined,
  path: string,
  nestedWhere: (filters: BracketQueryRecord) => Record<string, unknown>,
): Record<string, unknown> => {
  if (!isBracketQueryRecord(value) || isEmpty(value))
    throw makeError({ status: 400, message: `Relation '${path}' requires nested field filters.` });
  if (!field.isList && !Object.keys(value).some(isRelationOperator)) return nestedWhere(value);

  const operators: readonly string[] = field.isList
    ? TO_MANY_RELATION_OPERATORS
    : TO_ONE_RELATION_OPERATORS;
  return mapValues(value, (nested, operator) => {
    if (!operators.includes(operator)) {
      throw makeError({
        status: 400,
        message: `Relation operator '${operator}' is not valid on ${field.isList ? 'to-many' : 'to-one'} relation '${path}'. Valid: ${operators.join(', ')}.`,
      });
    }
    if (!isBracketQueryRecord(nested) || isEmpty(nested)) {
      throw makeError({
        status: 400,
        message: `Relation operator '${operator}' on '${path}' requires nested field filters.`,
      });
    }
    return nestedWhere(nested);
  });
};
