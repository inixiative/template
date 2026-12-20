/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { trigramFieldFilter } from '@template/db';
import {
  FIELD_OPERATORS,
  isTrigramFieldOperator,
  MAX_TRIGRAM_PREDICATES,
  MAX_TRIGRAM_TERM_LENGTH,
  type TrigramFieldOperator,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { fieldKindLabel, validOperatorsForField } from '#/lib/prisma/scalarOperators';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

export type ModelField = { model: string; fieldName: string; field: FieldEntry };

type TrigramFiltersOptions = {
  target: ModelField;
  /** The field's operators, trigram and others. */
  value: BracketQueryRecord;
  fieldPath: string;
  /** The trigram operators the route turned on. */
  searchOperators: readonly TrigramFieldOperator[];
  /** Counts the request's trigram filters, across every field. */
  counter: { count: number };
};

const refuse = (message: string): never => {
  throw makeError({ status: 400, message });
};

/** One filter per trigram operator in `value`. Refuses any the route did not turn on, and siblings it cannot honor. */
export const buildTrigramFilters = ({
  target,
  value,
  fieldPath,
  searchOperators,
  counter,
}: TrigramFiltersOptions): Record<string, unknown>[] => {
  const { model, fieldName, field } = target;
  const validOps = validOperatorsForField(field, { model, fieldName, searchOperators });
  const operators = Object.keys(value).filter(isTrigramFieldOperator);
  const where = `field '${fieldPath}'`;

  for (const key of Object.keys(value)) {
    if (isTrigramFieldOperator(key) && !validOps.includes(key))
      refuse(
        `Operator '${key}' is not valid for ${where} (${fieldKindLabel(field)}). Valid: ${validOps.join(', ')}.`,
      );
    if (key !== 'mode' && !(FIELD_OPERATORS as readonly string[]).includes(key))
      refuse(
        `Unknown operator '${key}' on ${where} (${fieldKindLabel(field)}). Valid: ${validOps.join(', ')}.`,
      );
  }
  if (value.mode !== undefined && value.mode !== 'insensitive')
    refuse(
      `Operator '${operators[0]}' on ${where} is always case-insensitive; mode '${String(value.mode)}' is not supported.`,
    );

  return operators.map((operator) => {
    const raw = value[operator];
    const term = typeof raw === 'string' ? raw.trim() : '';
    if (!term) refuse(`Operator '${operator}' on ${where} requires a non-empty string.`);
    if (term.length > MAX_TRIGRAM_TERM_LENGTH)
      refuse(
        `Operator '${operator}' on ${where} accepts at most ${MAX_TRIGRAM_TERM_LENGTH} characters.`,
      );
    counter.count += 1;
    if (counter.count > MAX_TRIGRAM_PREDICATES)
      refuse(
        `At most ${MAX_TRIGRAM_PREDICATES} trigram similarity predicates are allowed per request.`,
      );
    return trigramFieldFilter(model, fieldName, operator, term);
  });
};
