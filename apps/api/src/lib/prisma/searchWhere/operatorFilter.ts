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
import {
  coerceBooleanValue,
  coerceValueForField,
  fieldTypeLabel,
} from '#/lib/prisma/searchWhere/coerceValue';
import { validateAndTransformFieldReference } from '#/lib/prisma/searchWhere/fieldReference';
import { fuzzyTermFilter } from '#/lib/prisma/searchWhere/fuzzyTermFilter';
import { literalMatchValue } from '#/lib/prisma/searchWhere/literalMatchValue';
import type { BracketQueryContext, FilteredField } from '#/lib/prisma/searchWhere/types';
import { type BracketQueryRecord, isBracketQueryPrimitive } from '#/lib/utils/parseBracketNotation';

export const operatorFilter = (
  value: BracketQueryRecord,
  filteredField: FilteredField,
  capability: OperatorFieldFilterCapability,
  context: BracketQueryContext,
): Record<string, unknown> => {
  const { field, path } = filteredField;
  if (!some(value, (_, op) => op !== 'mode')) {
    throw makeError({
      status: 400,
      message: `Filter on '${path}' requires an operator.`,
    });
  }

  return mapValues(value, (opValue, op) => {
    if (op === 'mode' && capability.acceptsMode) {
      if (opValue === 'default' || opValue === 'insensitive') return opValue;
      throw makeError({
        status: 400,
        message: `Invalid 'mode' value '${String(opValue)}' on field '${path}'. Valid: default, insensitive.`,
      });
    }
    const operand = own(capability.operators, op);
    if (!operand) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' is not valid for field '${path}' (${fieldTypeLabel(field)}). Valid: ${Object.keys(capability.operators).join(', ')}.`,
      });
    }
    if (isBracketFieldReference(opValue)) {
      if (!operand.acceptsFieldReference) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${path}' (${fieldTypeLabel(field)}) does not support field references.`,
        });
      }
      // Prisma applies `mode: 'insensitive'` to the whole StringFilter (including FieldRef equality,
      // compiling it to ILIKE where the referenced field's `%`/`_` act as wildcards), so refuse `mode`
      // beside `[@]`.
      if (value.mode !== undefined) {
        throw makeError({
          status: 400,
          message: `Field reference on field '${path}' does not support 'mode'.`,
        });
      }
      return validateAndTransformFieldReference(opValue, op, filteredField, context);
    }
    if (operand.valueKind === 'boolean') {
      return coerceBooleanValue(opValue, path);
    }
    if (operand.cardinality === 'many') {
      if (opValue === null && operand.acceptsNull) return null;
      const items = castArray<unknown>(opValue);
      if (items.some((item) => !isBracketQueryPrimitive(item))) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${path}' expects scalar values.`,
        });
      }
      if (!operand.acceptsNullElement && items.includes(null)) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${path}' does not accept null values.`,
        });
      }
      return coerceValueForField(field, items, path);
    }
    if (!isBracketQueryPrimitive(opValue)) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${path}' expects a scalar value.`,
      });
    }
    if (opValue === null && !operand.acceptsNull) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${path}' does not accept null.`,
      });
    }
    if (operand.valueKind === 'fuzzyTerm') {
      return fuzzyTermFilter(opValue, value.mode, filteredField, context);
    }
    return literalMatchValue(
      op,
      coerceValueForField(field, opValue, path),
      value.mode === 'insensitive',
    );
  });
};
