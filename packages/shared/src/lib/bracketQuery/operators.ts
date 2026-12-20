/**
 * @atlas
 * @kind constant
 * @partOf primitive:shared
 * @uses none
 */
export const RELATION_OPERATORS = ['some', 'every', 'none', 'is', 'isNot'] as const;

// Prisma's boolean combinators, used as bracket-query segments with INDEXED children
// (`searchFields[AND][0][…]`) — siblings need indices because the record parse merges
// repeated keys. Structural like the relation operators: they group, never name a field.
// Order is not semantic, but the two differ where it counts: AND is associative with the
// enclosing AND and flattens into it, OR is not and must stay one condition.
export const COMBINATOR_OPERATORS = ['AND', 'OR'] as const;

export const ARRAY_FIELD_OPERATORS = ['in', 'notIn'] as const;

export const SCALAR_FIELD_OPERATORS = [
  'contains',
  'equals',
  'lt',
  'lte',
  'gt',
  'gte',
  'startsWith',
  'endsWith',
  'not',
] as const;

// Opt-in PostgreSQL trigram similarity operators (`%` and `<%`, backed by gin_trgm_ops).
// Not enabled by default on String fields — routes opt in via `searchOperators` and only
// columns registered in `TRIGRAM_FIELDS` accept them.
export const TRIGRAM_FIELD_OPERATORS = ['similar', 'wordSimilar'] as const;
// Scoring every row by similarity costs far more than `contains`, so a request gets few and short ones.
export const MAX_TRIGRAM_TERM_LENGTH = 50;
export const MAX_TRIGRAM_PREDICATES = 3;

export const FIELD_OPERATORS = [
  ...ARRAY_FIELD_OPERATORS,
  ...SCALAR_FIELD_OPERATORS,
  ...TRIGRAM_FIELD_OPERATORS,
] as const;

// Value operators for Json fields (bracket grammar). `path` is a selector, not a
// value op, so it's handled separately. Translating these into a Prisma JSON where
// is per-app — the `path` shape diverges (Postgres array vs MySQL JSONPath string).
export const JSON_FIELD_OPERATORS = [
  'equals',
  'not',
  'string_contains',
  'string_starts_with',
  'string_ends_with',
] as const;

export type RelationOperator = (typeof RELATION_OPERATORS)[number];
export type CombinatorOperator = (typeof COMBINATOR_OPERATORS)[number];
export type ArrayFieldOperator = (typeof ARRAY_FIELD_OPERATORS)[number];
export type ScalarFieldOperator = (typeof SCALAR_FIELD_OPERATORS)[number];
export type TrigramFieldOperator = (typeof TRIGRAM_FIELD_OPERATORS)[number];
export type FieldOperator = (typeof FIELD_OPERATORS)[number];
export type JsonFieldOperator = (typeof JSON_FIELD_OPERATORS)[number];

export const isArrayFieldOperator = (op: string): op is ArrayFieldOperator =>
  (ARRAY_FIELD_OPERATORS as readonly string[]).includes(op);

export const isTrigramFieldOperator = (op: string): op is TrigramFieldOperator =>
  (TRIGRAM_FIELD_OPERATORS as readonly string[]).includes(op);

export const isRelationOperator = (op: string): op is RelationOperator =>
  (RELATION_OPERATORS as readonly string[]).includes(op);

export const isCombinator = (op: string): op is CombinatorOperator =>
  (COMBINATOR_OPERATORS as readonly string[]).includes(op);
