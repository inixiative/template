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

export const LIST_FIELD_OPERATORS = ['has', 'hasSome', 'hasEvery', 'isEmpty'] as const;

// Operators that accept an explicit `null` operand (is-null / is-set / list-contains-null).
export const NULLABLE_FIELD_OPERATORS = ['equals', 'not', 'has'] as const;

// Scalar/enum operators that accept a same-model field reference (`[@]`).
// Pattern operators (`contains`/`startsWith`/`endsWith`) are excluded because Prisma compiles
// field-reference pattern filters to LIKE where the referenced field's `%`/`_` act as wildcards.
export const FIELD_REFERENCE_OPERATORS = ['equals', 'not', 'lt', 'lte', 'gt', 'gte'] as const;

export const FIELD_OPERATORS = [
  ...ARRAY_FIELD_OPERATORS,
  ...SCALAR_FIELD_OPERATORS,
  ...LIST_FIELD_OPERATORS,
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
export type ListFieldOperator = (typeof LIST_FIELD_OPERATORS)[number];
export type NullableFieldOperator = (typeof NULLABLE_FIELD_OPERATORS)[number];
export type FieldReferenceOperator = (typeof FIELD_REFERENCE_OPERATORS)[number];
export type FieldOperator = (typeof FIELD_OPERATORS)[number];
export type JsonFieldOperator = (typeof JSON_FIELD_OPERATORS)[number];

export const isArrayFieldOperator = (op: string): op is ArrayFieldOperator =>
  (ARRAY_FIELD_OPERATORS as readonly string[]).includes(op);

export const isListFieldOperator = (op: string): op is ListFieldOperator =>
  (LIST_FIELD_OPERATORS as readonly string[]).includes(op);

export const isNullableFieldOperator = (op: string): op is NullableFieldOperator =>
  (NULLABLE_FIELD_OPERATORS as readonly string[]).includes(op);

export const isFieldOperator = (op: string): op is FieldOperator =>
  (FIELD_OPERATORS as readonly string[]).includes(op);

export const isFieldReferenceOperator = (op: string): op is FieldReferenceOperator =>
  (FIELD_REFERENCE_OPERATORS as readonly string[]).includes(op);

export const isRelationOperator = (op: string): op is RelationOperator =>
  (RELATION_OPERATORS as readonly string[]).includes(op);

export const stripRelationOperators = (path: string): string =>
  path
    .split('.')
    .filter((segment) => !isRelationOperator(segment))
    .join('.');

export const isCombinator = (op: string): op is CombinatorOperator =>
  (COMBINATOR_OPERATORS as readonly string[]).includes(op);
