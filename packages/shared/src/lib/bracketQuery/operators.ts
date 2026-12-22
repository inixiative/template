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

export const ARRAY_FIELD_OPERATORS = ['in', 'notIn', 'hasSome', 'hasEvery'] as const;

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
  'has',
  'isEmpty',
] as const;

// Scalar/enum operators that accept a same-model field reference (`[@]`).
// Pattern operators (`contains`/`startsWith`/`endsWith`) are excluded because Prisma compiles
// field-reference pattern filters to LIKE where the referenced field's `%`/`_` act as wildcards.
export const FIELD_REFERENCE_OPERATORS = ['equals', 'not', 'lt', 'lte', 'gt', 'gte'] as const;

// PostgreSQL trigram similarity operators (`%` and `<%`). A searchable String column accepts them
// when it has a `gin_trgm_ops` GIN index (`hasTrigramIndex` in @template/db).
export const TRIGRAM_FIELD_OPERATORS = ['similar', 'wordSimilar'] as const;
// One request with ten 100-character fuzzy filters took 3.1 s over 200,000 rows; one of 50 characters
// took 10 ms (local Postgres, 2026-12-21). A search box sends one term.
export const MAX_TRIGRAM_TERM_LENGTH = 50;
export const MAX_TRIGRAM_PREDICATES = 1;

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
export type FieldReferenceOperator = (typeof FIELD_REFERENCE_OPERATORS)[number];
export type TrigramFieldOperator = (typeof TRIGRAM_FIELD_OPERATORS)[number];
export type FieldOperator = (typeof FIELD_OPERATORS)[number];
export type JsonFieldOperator = (typeof JSON_FIELD_OPERATORS)[number];

export const isArrayFieldOperator = (op: string): op is ArrayFieldOperator =>
  (ARRAY_FIELD_OPERATORS as readonly string[]).includes(op);

export const isFieldOperator = (op: string): op is FieldOperator =>
  (FIELD_OPERATORS as readonly string[]).includes(op);

export const isFieldReferenceOperator = (op: string): op is FieldReferenceOperator =>
  (FIELD_REFERENCE_OPERATORS as readonly string[]).includes(op);

export const isTrigramFieldOperator = (op: string): op is TrigramFieldOperator =>
  (TRIGRAM_FIELD_OPERATORS as readonly string[]).includes(op);

export const isRelationOperator = (op: string): op is RelationOperator =>
  (RELATION_OPERATORS as readonly string[]).includes(op);

export const stripRelationOperators = (path: string): string =>
  path
    .split('.')
    .filter((segment) => !isRelationOperator(segment))
    .join('.');

export const isCombinator = (op: string): op is CombinatorOperator =>
  (COMBINATOR_OPERATORS as readonly string[]).includes(op);
