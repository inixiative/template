/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { escapeLikePattern } from '#/lib/prisma/searchWhere/escapeLikePattern';

const PATTERN_OPS = new Set(['contains', 'startsWith', 'endsWith']);
const EQUALITY_OPS = new Set(['equals', 'not']);

export const literalMatchValue = (op: string, value: unknown, insensitive: boolean): unknown =>
  typeof value === 'string' && (PATTERN_OPS.has(op) || (insensitive && EQUALITY_OPS.has(op)))
    ? escapeLikePattern(value)
    : value;
