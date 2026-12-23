/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
import { isBracketFieldReference } from '@template/shared/bracketQuery';
import { castArray, mapValues, some } from 'lodash-es';
import { makeError } from '#/lib/errors';
import type { OperatorFieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { coerceValueForField } from '#/lib/prisma/searchWhere/coerceValueForField';
import { coerceValueToType } from '#/lib/prisma/searchWhere/coerceValueToType';
import { escapeLikePatternForOperator } from '#/lib/prisma/searchWhere/escapeLikePatternForOperator';
import { fieldReferenceToPrismaFieldReference } from '#/lib/prisma/searchWhere/fieldReferenceToPrismaFieldReference';
import { fieldTypeLabel } from '#/lib/prisma/searchWhere/fieldTypeLabel';
import { fuzzyTermToRawWhereLeaf } from '#/lib/prisma/searchWhere/fuzzyTermToRawWhereLeaf';
import type { BracketQueryContext, FilteredField } from '#/lib/prisma/searchWhere/types';
import { type BracketQueryRecord, isBracketQueryPrimitive } from '#/lib/utils/parseBracketNotation';

export const operatorsToPrismaFilter = (
  operators: BracketQueryRecord,
  filteredField: FilteredField,
  capability: OperatorFieldFilterCapability,
  context: BracketQueryContext,
): Record<string, unknown> => {
  const { field, path } = filteredField;
  if (!some(operators, (_, operator) => operator !== 'mode')) {
    throw makeError({
      status: 400,
      message: `Filter on '${path}' requires an operator.`,
    });
  }

  return mapValues(operators, (value, operator) => {
    if (operator === 'mode' && capability.acceptsMode) {
      if (value === 'default' || value === 'insensitive') return value;
      throw makeError({
        status: 400,
        message: `Invalid 'mode' value '${String(value)}' on field '${path}'. Valid: default, insensitive.`,
      });
    }
    const operand = own(capability.operators, operator);
    if (!operand) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' is not valid for field '${path}' (${fieldTypeLabel(field)}). Valid: ${Object.keys(capability.operators).join(', ')}.`,
      });
    }
    if (isBracketFieldReference(value)) {
      if (!operand.acceptsFieldReference) {
        throw makeError({
          status: 400,
          message: `Operator '${operator}' on field '${path}' (${fieldTypeLabel(field)}) does not support field references.`,
        });
      }
      // Prisma applies `mode: 'insensitive'` to the whole StringFilter (including FieldRef equality,
      // compiling it to ILIKE where the referenced field's `%`/`_` act as wildcards), so refuse `mode`
      // beside `[@]`.
      if (operators.mode !== undefined) {
        throw makeError({
          status: 400,
          message: `Field reference on field '${path}' does not support 'mode'.`,
        });
      }
      return fieldReferenceToPrismaFieldReference(value, operator, filteredField, context);
    }
    if (operand.valueKind === 'boolean') {
      return coerceValueToType('Boolean', value, path);
    }
    if (operand.cardinality === 'many') {
      if (value === null && operand.acceptsNull) return null;
      const items = castArray<unknown>(value);
      if (items.some((item) => !isBracketQueryPrimitive(item))) {
        throw makeError({
          status: 400,
          message: `Operator '${operator}' on field '${path}' expects scalar values.`,
        });
      }
      if (!operand.acceptsNullElement && items.includes(null)) {
        throw makeError({
          status: 400,
          message: `Operator '${operator}' on field '${path}' does not accept null values.`,
        });
      }
      return coerceValueForField(field, items, path);
    }
    if (!isBracketQueryPrimitive(value)) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on field '${path}' expects a scalar value.`,
      });
    }
    if (value === null && !operand.acceptsNull) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on field '${path}' does not accept null.`,
      });
    }
    if (operand.valueKind === 'fuzzyTerm') {
      return fuzzyTermToRawWhereLeaf(value, operators.mode, filteredField, context);
    }
    return escapeLikePatternForOperator(
      operator,
      coerceValueForField(field, value, path),
      operators.mode === 'insensitive',
    );
  });
};
