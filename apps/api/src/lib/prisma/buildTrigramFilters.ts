/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { trigramFieldFilter } from '@template/db';
import {
  MAX_TRIGRAM_PREDICATES,
  MAX_TRIGRAM_TERM_LENGTH,
  TRIGRAM_FIELD_OPERATORS,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type TrigramFiltersOptions = {
  model: string;
  fieldName: string;
  trigramOperators: BracketQueryRecord;
  mode: unknown;
  fieldPath: string;
  trigramFilterCount: { count: number };
};

export const buildTrigramFilters = ({
  model,
  fieldName,
  trigramOperators,
  mode,
  fieldPath,
  trigramFilterCount,
}: TrigramFiltersOptions): Record<string, unknown>[] =>
  TRIGRAM_FIELD_OPERATORS.filter((operator) => operator in trigramOperators).map((operator) => {
    const value = trigramOperators[operator];
    if (mode !== undefined && mode !== 'insensitive') {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on field '${fieldPath}' is always case-insensitive; mode '${String(mode)}' is not supported.`,
      });
    }
    const term = typeof value === 'string' ? value.trim() : '';
    if (!term) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on field '${fieldPath}' requires a non-empty string.`,
      });
    }
    if (term.length > MAX_TRIGRAM_TERM_LENGTH) {
      throw makeError({
        status: 400,
        message: `Operator '${operator}' on field '${fieldPath}' accepts at most ${MAX_TRIGRAM_TERM_LENGTH} characters.`,
      });
    }
    trigramFilterCount.count += 1;
    if (trigramFilterCount.count > MAX_TRIGRAM_PREDICATES) {
      throw makeError({
        status: 400,
        message: `Too many trigram similarity filters: a request may hold ${MAX_TRIGRAM_PREDICATES}.`,
      });
    }
    return trigramFieldFilter(model, fieldName, operator, term);
  });
