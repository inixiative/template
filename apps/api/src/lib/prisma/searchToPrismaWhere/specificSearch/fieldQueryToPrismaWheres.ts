/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import {
  FIELD_REFERENCE_OPERATORS,
  isBracketFieldReference,
  isBracketSymbol,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import {
  type FieldFilterCapability,
  fieldFilterCapability,
} from '#/lib/prisma/fieldFilterCapability';
import { bracketJsonOperatorsToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/specificSearch/bracketJsonOperatorsToPrismaOperators';
import { bracketOperatorsToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/specificSearch/bracketOperatorsToPrismaOperators';
import { fieldTypeLabel } from '#/lib/prisma/searchToPrismaWhere/specificSearch/fieldTypeLabel';
import { prismaOperatorsToWheresPrismaAccepts } from '#/lib/prisma/searchToPrismaWhere/specificSearch/prismaOperatorsToWheresPrismaAccepts';
import type {
  BracketQueryContext,
  PrismaWhere,
  QueriedField,
} from '#/lib/prisma/searchToPrismaWhere/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

// `name=x` is shorthand for the field's default operator, `name[contains]=x`.
const fieldQueryToBracketOperators = (
  fieldQuery: BracketQueryValue | undefined,
  capability: FieldFilterCapability,
  path: string,
): BracketQueryRecord => {
  if (isBracketQueryRecord(fieldQuery)) return fieldQuery;
  if (isBracketFieldReference(fieldQuery))
    throw makeError({
      status: 400,
      message: `Field reference on field '${path}' requires an explicit operator (${FIELD_REFERENCE_OPERATORS.join(', ')}).`,
    });
  if (Array.isArray(fieldQuery))
    throw makeError({
      status: 400,
      message: `Field '${path}' does not support array values without an operator`,
    });
  if (capability.kind === 'json' && !isBracketSymbol(fieldQuery))
    throw makeError({
      status: 400,
      message: `Json field '${path}' requires an operator (path, string_contains, …)`,
    });
  return { [fieldQuery === null ? 'equals' : capability.bare.operator]: fieldQuery };
};

export const fieldQueryToPrismaWheres = (
  queriedField: QueriedField,
  fieldQuery: BracketQueryValue | undefined,
  context: BracketQueryContext,
): PrismaWhere[] => {
  const { model, name, field, path } = queriedField;
  const capability = fieldFilterCapability(model, name, field);
  if (!capability)
    throw makeError({
      status: 400,
      message: `Field '${path}' (${fieldTypeLabel(field)}) cannot be filtered.`,
    });
  const operators = fieldQueryToBracketOperators(fieldQuery, capability, path);
  if (capability.kind === 'json')
    return [{ [name]: bracketJsonOperatorsToPrismaOperators(operators, path) }];
  return prismaOperatorsToWheresPrismaAccepts(
    name,
    field,
    bracketOperatorsToPrismaOperators(operators, queriedField, capability, context),
  );
};
