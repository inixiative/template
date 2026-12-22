/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { isRelationOperator } from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import type { SearchFieldsContext } from '#/lib/prisma/whereClause/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

const TO_MANY_RELATION_OPERATORS: ReadonlySet<string> = new Set(['some', 'every', 'none']);
const TO_ONE_RELATION_OPERATORS: ReadonlySet<string> = new Set(['is', 'isNot']);

export const relationWhere = (
  field: FieldEntry | undefined,
  value: BracketQueryRecord,
  path: string,
  { searchableFields, skipFieldValidation }: SearchFieldsContext,
  nestedWhere: (filters: BracketQueryRecord) => BracketQueryRecord,
): BracketQueryRecord => {
  if (
    !skipFieldValidation &&
    !searchableFields.some((f) => f === path || f.startsWith(`${path}.`))
  ) {
    throw makeError({
      status: 400,
      message: `Relation '${path}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
    });
  }
  let allowedRelationOps: ReadonlySet<string> | undefined;
  if (field?.kind === 'object') {
    allowedRelationOps = field.isList ? TO_MANY_RELATION_OPERATORS : TO_ONE_RELATION_OPERATORS;
  }
  const transformedRelation: BracketQueryRecord = {};
  for (const [opKey, opValue] of Object.entries(value)) {
    if (opValue === undefined) continue;
    if (!isRelationOperator(opKey)) {
      throw makeError({
        status: 400,
        message: `Unknown relation operator '${opKey}' on '${path}'.`,
      });
    }
    if (allowedRelationOps && !allowedRelationOps.has(opKey)) {
      const cardinalityLabel = field?.isList ? 'to-many' : 'to-one';
      throw makeError({
        status: 400,
        message: `Relation operator '${opKey}' is not valid on ${cardinalityLabel} relation '${path}'. Valid: ${[...allowedRelationOps].join(', ')}.`,
      });
    }
    if (!isBracketQueryRecord(opValue)) {
      throw makeError({
        status: 400,
        message: `Relation operator '${opKey}' on '${path}' requires nested field filters.`,
      });
    }
    transformedRelation[opKey] = nestedWhere(opValue) as BracketQueryValue;
  }
  return transformedRelation;
};
