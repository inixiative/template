/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
import { dialect } from '@template/db/lens';
import { hasBracketFieldReference } from '@template/shared/bracketQuery';
import { mapValues, pickBy, some } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { JSON_FILTER_OPERATORS } from '#/lib/prisma/fieldFilterCapability';
import { escapeLikePattern } from '#/lib/prisma/whereClause/escapeLikePattern';
import type { BracketQueryRecord, BracketQueryValue } from '#/lib/utils/parseBracketNotation';

// `path` arrives as dotted string or array; normalize to segments, then let the
// dialect render the provider form (Postgres key array / MySQL JSONPath string).
const toSegments = (value: BracketQueryValue): string[] => {
  if (
    Array.isArray(value) &&
    value.every((segment): segment is string => typeof segment === 'string')
  ) {
    return value;
  }
  if (typeof value === 'string') return value.split('.').filter(Boolean);
  throw makeError({ status: 400, message: 'json filter `path` must be a string or string[]' });
};

// Translate a JsonFilter request object into a Prisma JSON where value.
export const buildJsonWhere = (
  input: BracketQueryRecord,
  fieldPath: string,
): Record<string, unknown> => {
  const defined = pickBy(input, (value): value is BracketQueryValue => value !== undefined);
  if (!some(defined, (_, key) => key !== 'path')) {
    throw makeError({
      status: 400,
      message: `Json filter on '${fieldPath}' requires an operator alongside 'path'.`,
    });
  }
  return mapValues(defined, (value, op) => {
    if (hasBracketFieldReference(value)) {
      throw makeError({
        status: 400,
        message: `Json field '${fieldPath}' does not support field references.`,
      });
    }
    if (op === 'path') return dialect.jsonPath(toSegments(value));
    const valueKind = own(JSON_FILTER_OPERATORS, op);
    if (!valueKind) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' is not valid for json field '${fieldPath}'. Valid: path, ${Object.keys(JSON_FILTER_OPERATORS).join(', ')}.`,
      });
    }
    if (valueKind === 'string') {
      if (typeof value !== 'string') {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on json field '${fieldPath}' expects a string value.`,
        });
      }
      return escapeLikePattern(value);
    }
    if (value === null) return dialect.jsonNull;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on json field '${fieldPath}' expects a scalar JSON value.`,
      });
    }
    return value;
  });
};
