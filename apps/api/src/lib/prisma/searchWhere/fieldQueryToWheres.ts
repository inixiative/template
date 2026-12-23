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
import { fieldTypeLabel } from '#/lib/prisma/searchWhere/fieldTypeLabel';
import { jsonOperatorsToPrismaFilter } from '#/lib/prisma/searchWhere/jsonOperatorsToPrismaFilter';
import { operatorsToPrismaFilter } from '#/lib/prisma/searchWhere/operatorsToPrismaFilter';
import { splitPrismaFilterIntoWheres } from '#/lib/prisma/searchWhere/splitPrismaFilterIntoWheres';
import type { BracketQueryContext, FilteredField } from '#/lib/prisma/searchWhere/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

// `name=x` is shorthand for the field's default operator, `name[contains]=x`.
const operatorsFromFieldQuery = (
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

export const fieldQueryToWheres = (
  filteredField: FilteredField,
  fieldQuery: BracketQueryValue | undefined,
  context: BracketQueryContext,
): Record<string, unknown>[] => {
  const { model, name, field, path } = filteredField;
  const capability = fieldFilterCapability(model, name, field);
  if (!capability)
    throw makeError({
      status: 400,
      message: `Field '${path}' (${fieldTypeLabel(field)}) cannot be filtered.`,
    });
  const operators = operatorsFromFieldQuery(fieldQuery, capability, path);
  if (capability.kind === 'json') return [{ [name]: jsonOperatorsToPrismaFilter(operators, path) }];
  return splitPrismaFilterIntoWheres(
    name,
    field,
    operatorsToPrismaFilter(operators, filteredField, capability, context),
  );
};
