/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
import { dialect } from '@template/db/lens';
import { someValue } from '@template/shared/utils';
import { mapValues } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import { JSON_FILTER_OPERATORS } from '#/lib/prisma/fieldFilterCapability';
import { escapeLikePattern } from '#/lib/prisma/searchToPrismaWhere/escapeLikePattern';
import type { PrismaOperators } from '#/lib/prisma/searchToPrismaWhere/types';
import type { BracketQueryRecord, BracketQueryValue } from '#/lib/utils/parseBracketNotation';

// `path` arrives as dotted string or array; normalize to segments, then let the
// dialect render the provider form (Postgres key array / MySQL JSONPath string).
const jsonPathToSegments = (value: BracketQueryValue | undefined): string[] => {
  if (
    Array.isArray(value) &&
    value.every((segment): segment is string => typeof segment === 'string')
  ) {
    return value;
  }
  if (typeof value === 'string') return value.split('.').filter(Boolean);
  throw makeError({ status: 400, message: 'json filter `path` must be a string or string[]' });
};

export const bracketJsonOperatorsToPrismaOperators = (
  operators: BracketQueryRecord,
  fieldPath: string,
): PrismaOperators => {
  if (!someValue(operators, (_, key) => key !== 'path')) {
    throw makeError({
      status: 400,
      message: `Json filter on '${fieldPath}' requires an operator alongside 'path'.`,
    });
  }
  return mapValues(operators, (value, operator) => {
    if (operator === 'path') return dialect.jsonPath(jsonPathToSegments(value));
    const valueKind = own(JSON_FILTER_OPERATORS, operator);
    if (!valueKind) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' is not valid for json field '${fieldPath}'. Valid: path, ${Object.keys(JSON_FILTER_OPERATORS).join(', ')}.`,
      });
    }
    if (valueKind === 'string') {
      if (typeof value !== 'string') {
        throw makeError({
          status: 400,
          message: `Operator '${operator}' on json field '${fieldPath}' expects a string value.`,
        });
      }
      return escapeLikePattern(value);
    }
    if (value === null) return dialect.jsonNull;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on json field '${fieldPath}' expects a scalar JSON value.`,
      });
    }
    return value;
  });
};
