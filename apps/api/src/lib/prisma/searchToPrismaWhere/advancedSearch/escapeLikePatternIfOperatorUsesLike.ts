/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { escapeLikePattern } from '#/lib/prisma/searchToPrismaWhere/escapeLikePattern';

const PATTERN_OPERATORS = new Set(['contains', 'startsWith', 'endsWith']);
const EQUALITY_OPERATORS = new Set(['equals', 'not']);

export const escapeLikePatternIfOperatorUsesLike = (
  operator: string,
  value: unknown,
  insensitive: boolean,
): unknown =>
  typeof value === 'string' &&
  (PATTERN_OPERATORS.has(operator) || (insensitive && EQUALITY_OPERATORS.has(operator)))
    ? escapeLikePattern(value)
    : value;
