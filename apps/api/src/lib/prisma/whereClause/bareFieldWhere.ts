/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { dialect } from '@template/db/lens';
import { isBracketSymbol, stripRelationOperators } from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { fieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
import { assertFieldSearchable } from '#/lib/prisma/whereClause/assertFieldSearchable';
import { coerceValueForField, fieldTypeLabel } from '#/lib/prisma/whereClause/coerceValue';
import { literalMatchValue } from '#/lib/prisma/whereClause/literalMatchValue';
import type { SearchFieldsContext } from '#/lib/prisma/whereClause/types';
import { validateEnumValues } from '#/lib/prisma/whereClause/validateEnumValues';
import type { BracketQueryPrimitive } from '#/lib/utils/parseBracketNotation';

// Bare scalar — apply field's default operator + coerce.
export const bareFieldWhere = (
  field: FieldEntry | undefined,
  value: BracketQueryPrimitive,
  path: string,
  context: SearchFieldsContext,
): BracketQueryPrimitive | Record<string, unknown> => {
  if (!isValidPathNotation(path)) {
    throw makeError({ status: 400, message: `Invalid search field: ${path}` });
  }
  assertFieldSearchable(path, context);
  // Path doesn't resolve in the schema (admin bypass let through an
  // unknown field, or it's a synthetic path). Pass through as-is.
  if (!field) return value;
  if (field.kind === 'enum') {
    validateEnumValues(value, context.enumValuesAt(stripRelationOperators(path)), path);
  }
  const capability = fieldFilterCapability(field);
  if (!capability) {
    throw makeError({
      status: 400,
      message: `Field '${path}' (${fieldTypeLabel(field)}) does not support bare values.`,
    });
  }
  if (capability.kind === 'json') {
    if (!isBracketSymbol(value)) {
      throw makeError({
        status: 400,
        message: `Json field '${path}' requires an operator (path, string_contains, …)`,
      });
    }
    return { equals: value === null ? dialect.jsonNull : value };
  }
  if (value === null) {
    if (!capability.bare.valueTypes.includes('null')) {
      throw makeError({
        status: 400,
        message: `Field '${path}' (${fieldTypeLabel(field)}) does not accept null.`,
      });
    }
    return { equals: null };
  }
  const op = capability.bare.operator;
  return { [op]: literalMatchValue(field, op, coerceValueForField(field, value), false) };
};
