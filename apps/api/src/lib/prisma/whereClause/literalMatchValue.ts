/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { escapeLikePattern } from '#/lib/prisma/whereClause/escapeLikePattern';

const PATTERN_OPS = new Set(['contains', 'startsWith', 'endsWith']);
const EQUALITY_OPS = new Set(['equals', 'not']);

export const literalMatchValue = (
  field: FieldEntry,
  op: string,
  value: unknown,
  insensitive: boolean,
): unknown =>
  typeof value === 'string' &&
  field.kind === 'scalar' &&
  field.type === 'String' &&
  !field.isList &&
  (PATTERN_OPS.has(op) || (insensitive && EQUALITY_OPS.has(op)))
    ? escapeLikePattern(value)
    : value;
