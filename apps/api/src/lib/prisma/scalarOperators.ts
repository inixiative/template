import type { FieldEntry } from '@inixiative/field-map';
import { TRIGRAM_FIELD_OPERATORS } from '@template/shared/bracketQuery';

/**
 * @atlas
 * @kind constant
 * @partOf infrastructure:prisma
 * @uses none
 */

const ENUM_OPS = ['equals', 'in', 'notIn', 'not'] as const;

// json entry is intentionally empty so any operator on a json field reads
// as "invalid" — coerceValueForField throws on json before this is consulted,
// but the empty list is the right answer either way.
const OPERATORS_BY_TYPE: Record<string, readonly string[]> = {
  String: ['contains', 'startsWith', 'endsWith', 'equals', 'in', 'notIn', 'not'],
  Int: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  BigInt: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  Float: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  Decimal: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  DateTime: ['equals', 'gt', 'gte', 'lt', 'lte', 'not'],
  Boolean: ['equals', 'not'],
  Json: [],
};

// Bare-value shorthand: when a caller doesn't wrap a value in `{ op: val }`,
// fall back to the most natural op. Strings get fuzzy match; everything
// else gets exact equality.
const DEFAULT_OP_BY_TYPE: Record<string, string> = {
  String: 'contains',
};

type FieldLike = {
  kind: string;
  type?: string;
  isList?: boolean;
};

export const isTextField = (field: FieldLike): boolean =>
  field.kind === 'scalar' && field.type === 'String' && !field.isList;

type ValidOperatorsOptions = {
  /** The column has a `gin_trgm_ops` GIN index (`hasTrigramIndex`). */
  trigramIndexed?: boolean;
};

export const validOperatorsForField = (
  field: FieldEntry,
  options?: ValidOperatorsOptions,
): readonly string[] => {
  if (field.kind === 'enum') return ENUM_OPS;
  if (field.kind !== 'scalar') return [];
  const base = OPERATORS_BY_TYPE[field.type] ?? [];
  if (!options?.trigramIndexed || !isTextField(field)) return base;
  return [...base, ...TRIGRAM_FIELD_OPERATORS];
};

export const defaultOperatorForField = (field: FieldEntry): string =>
  field.kind === 'scalar' ? (DEFAULT_OP_BY_TYPE[field.type] ?? 'equals') : 'equals';

export const fieldKindLabel = (field: FieldEntry): string =>
  field.kind === 'enum' ? 'enum' : field.type;
