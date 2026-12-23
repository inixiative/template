/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import {
  isRelationOperator,
  TO_MANY_RELATION_OPERATORS,
  TO_ONE_RELATION_OPERATORS,
} from '@template/shared/bracketQuery';
import { isEmpty } from '@template/shared/utils';
import { mapValues } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { PrismaWhere, QueriedField } from '#/lib/prisma/searchToPrismaWhere/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

export const relationQueryToPrismaWhere = (
  { name, field, path }: QueriedField,
  relationQuery: BracketQueryValue | undefined,
  nestedQueryToPrismaWhere: (nestedQuery: BracketQueryRecord) => PrismaWhere,
): PrismaWhere => {
  if (!isBracketQueryRecord(relationQuery) || isEmpty(relationQuery))
    throw makeError({ status: 400, message: `Relation '${path}' requires nested field filters.` });
  if (!field.isList && !Object.keys(relationQuery).some(isRelationOperator))
    return { [name]: nestedQueryToPrismaWhere(relationQuery) };

  const operators: readonly string[] = field.isList
    ? TO_MANY_RELATION_OPERATORS
    : TO_ONE_RELATION_OPERATORS;
  const prismaOperators = mapValues(relationQuery, (nestedQuery, operator) => {
    if (!operators.includes(operator)) {
      throw makeError({
        status: 400,
        message: `Relation operator '${operator}' is not valid on ${field.isList ? 'to-many' : 'to-one'} relation '${path}'. Valid: ${operators.join(', ')}.`,
      });
    }
    if (!isBracketQueryRecord(nestedQuery) || isEmpty(nestedQuery)) {
      throw makeError({
        status: 400,
        message: `Relation operator '${operator}' on '${path}' requires nested field filters.`,
      });
    }
    return nestedQueryToPrismaWhere(nestedQuery);
  });
  return { [name]: prismaOperators };
};
