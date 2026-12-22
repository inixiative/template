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
import { fieldTypeLabel } from '#/lib/prisma/searchWhere/coerceValue';
import { buildJsonWhere } from '#/lib/prisma/searchWhere/jsonFilter';
import { operatorConditions } from '#/lib/prisma/searchWhere/operatorConditions';
import { operatorFilter } from '#/lib/prisma/searchWhere/operatorFilter';
import type { BracketQueryContext, FilteredField } from '#/lib/prisma/searchWhere/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

// `name=x` is shorthand for the field's default operator, `name[contains]=x`.
const operatorsOf = (
  value: BracketQueryValue | undefined,
  capability: FieldFilterCapability,
  path: string,
): BracketQueryRecord => {
  if (isBracketQueryRecord(value)) return value;
  if (isBracketFieldReference(value))
    throw makeError({
      status: 400,
      message: `Field reference on field '${path}' requires an explicit operator (${FIELD_REFERENCE_OPERATORS.join(', ')}).`,
    });
  if (Array.isArray(value))
    throw makeError({
      status: 400,
      message: `Field '${path}' does not support array values without an operator`,
    });
  if (capability.kind === 'json' && !isBracketSymbol(value))
    throw makeError({
      status: 400,
      message: `Json field '${path}' requires an operator (path, string_contains, …)`,
    });
  return { [value === null ? 'equals' : capability.bare.operator]: value };
};

export const fieldConditions = (
  filteredField: FilteredField,
  value: BracketQueryValue | undefined,
  context: BracketQueryContext,
): Record<string, unknown>[] => {
  const { model, name, field, path } = filteredField;
  const capability = fieldFilterCapability(model, name, field);
  if (!capability)
    throw makeError({
      status: 400,
      message: `Field '${path}' (${fieldTypeLabel(field)}) cannot be filtered.`,
    });
  const operators = operatorsOf(value, capability, path);
  if (capability.kind === 'json') return [{ [name]: buildJsonWhere(operators, path) }];
  return operatorConditions(
    name,
    field,
    operatorFilter(operators, filteredField, capability, context),
  );
};
