/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
import { isBracketFieldReference } from '@template/shared/bracketQuery';
import { castArray } from '@template/shared/utils/castArray';
import { mapValues } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { OperatorFieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { bracketFieldReferenceToPrismaFieldReference } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/bracketFieldReferenceToPrismaFieldReference';
import { coerceValueForField } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/coerceValueForField';
import { coerceValueToScalarType } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/coerceValueToScalarType';
import { escapeLikePatternIfOperatorUsesLike } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/escapeLikePatternIfOperatorUsesLike';
import { fieldTypeLabel } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/fieldTypeLabel';
import { fuzzyTermToRawWhereLeaf } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/fuzzyTermToRawWhereLeaf';
import type {
  BracketQueryContext,
  PrismaOperators,
  QueriedField,
} from '#/lib/prisma/searchToPrismaWhere/types';
import { type BracketQueryRecord, isBracketQueryPrimitive } from '#/lib/utils/parseBracketNotation';

export const bracketOperatorsToPrismaOperators = (
  operators: BracketQueryRecord,
  queriedField: QueriedField,
  capability: OperatorFieldFilterCapability,
  context: BracketQueryContext,
): PrismaOperators => {
  const { field, path } = queriedField;
  if (!Object.keys(operators).some((operator) => operator !== 'mode')) {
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
      return bracketFieldReferenceToPrismaFieldReference(value, operator, queriedField, context);
    }
    if (operand.valueKind === 'boolean') {
      return coerceValueToScalarType('Boolean', value, path);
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
      return fuzzyTermToRawWhereLeaf(value, operators.mode, queriedField, context);
    }
    return escapeLikePatternIfOperatorUsesLike(
      operator,
      coerceValueForField(field, value, path),
      operators.mode === 'insensitive',
    );
  });
};
