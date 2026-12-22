/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { trigramFieldFilter } from '@template/db';
import {
  isTrigramFieldOperator,
  MAX_TRIGRAM_PREDICATES,
  MAX_TRIGRAM_TERM_LENGTH,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import type { TrigramColumn } from '#/lib/prisma/trigramColumnAtPath';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type TrigramFiltersOptions = {
  column: TrigramColumn;
  trigramOperators: BracketQueryRecord;
  mode: unknown;
  fieldPath: string;
  trigramFilterCount: { count: number };
};

const refuse = (message: string): never => {
  throw makeError({ status: 400, message });
};

export const buildTrigramFilters = ({
  column,
  trigramOperators,
  mode,
  fieldPath,
  trigramFilterCount,
}: TrigramFiltersOptions): Record<string, unknown>[] =>
  Object.entries(trigramOperators).map(([operator, value]) => {
    if (!isTrigramFieldOperator(operator)) {
      return refuse(`'${operator}' on field '${fieldPath}' is not a trigram operator.`);
    }
    if (mode !== undefined && mode !== 'insensitive') {
      refuse(
        `Operator '${operator}' on field '${fieldPath}' is always case-insensitive; mode '${String(mode)}' is not supported.`,
      );
    }
    const term = typeof value === 'string' ? value.trim() : '';
    if (!term)
      refuse(`Operator '${operator}' on field '${fieldPath}' requires a non-empty string.`);
    if (term.length > MAX_TRIGRAM_TERM_LENGTH) {
      refuse(
        `Operator '${operator}' on field '${fieldPath}' accepts at most ${MAX_TRIGRAM_TERM_LENGTH} characters.`,
      );
    }
    trigramFilterCount.count += 1;
    if (trigramFilterCount.count > MAX_TRIGRAM_PREDICATES) {
      refuse(`Too many trigram similarity filters: a request may hold ${MAX_TRIGRAM_PREDICATES}.`);
    }
    return trigramFieldFilter(column.model, column.fieldName, operator, term);
  });
