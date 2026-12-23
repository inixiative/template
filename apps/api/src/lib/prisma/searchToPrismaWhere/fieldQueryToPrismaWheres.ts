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
import { fieldTypeLabel } from '#/lib/prisma/searchToPrismaWhere/fieldTypeLabel';
import { jsonFieldOperatorsToPrismaFilter } from '#/lib/prisma/searchToPrismaWhere/jsonFieldOperatorsToPrismaFilter';
import { operatorsToPrismaFilter } from '#/lib/prisma/searchToPrismaWhere/operatorsToPrismaFilter';
import { splitOperatorsPrismaCannotCombine } from '#/lib/prisma/searchToPrismaWhere/splitOperatorsPrismaCannotCombine';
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
const fieldQueryToOperators = (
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
  const operators = fieldQueryToOperators(fieldQuery, capability, path);
  if (capability.kind === 'json')
    return [{ [name]: jsonFieldOperatorsToPrismaFilter(operators, path) }];
  return splitOperatorsPrismaCannotCombine(
    name,
    field,
    operatorsToPrismaFilter(operators, queriedField, capability, context),
  );
};
