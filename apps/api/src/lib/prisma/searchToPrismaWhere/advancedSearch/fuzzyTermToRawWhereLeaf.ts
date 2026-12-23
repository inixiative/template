/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fuzzyFieldFilter } from '@template/db';
import {
  FUZZY_OPERATOR,
  MAX_FUZZY_FILTERS,
  MAX_FUZZY_TERM_LENGTH,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import type {
  BracketQueryContext,
  PrismaOperators,
  QueriedField,
} from '#/lib/prisma/searchToPrismaWhere/types';
import type { BracketQueryPrimitive } from '#/lib/utils/parseBracketNotation';

export const fuzzyTermToRawWhereLeaf = (
  value: BracketQueryPrimitive,
  mode: unknown,
  { model, name, path }: QueriedField,
  { fuzzyFilterCount }: BracketQueryContext,
): PrismaOperators => {
  if (mode === 'default') {
    throw makeError({
      status: 400,
      message: `Operator '${FUZZY_OPERATOR}' on field '${path}' is always case-insensitive; mode 'default' is not supported.`,
    });
  }
  const term = typeof value === 'string' ? value.trim() : '';
  if (!term || term.length > MAX_FUZZY_TERM_LENGTH) {
    throw makeError({
      status: 400,
      message: `Operator '${FUZZY_OPERATOR}' on field '${path}' takes a string of 1 to ${MAX_FUZZY_TERM_LENGTH} characters.`,
    });
  }
  fuzzyFilterCount.count += 1;
  if (fuzzyFilterCount.count > MAX_FUZZY_FILTERS) {
    throw makeError({
      status: 400,
      message: `Too many fuzzy filters: a request may hold ${MAX_FUZZY_FILTERS}.`,
    });
  }
  return fuzzyFieldFilter(model, name, term);
};
