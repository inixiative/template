/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { makeError } from '#/lib/errors';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

const MAX_COMBINATOR_GROUPS = 25;

// `{ '0': …, '1': … }` → ordered array. The wire carries combinator groups under numeric
// segments and the parse yields numeric-STRING keys, never a real array, so order comes from
// the key rather than insertion.
export const combinatorQueryToBracketQueries = (
  combinator: string,
  combinatorQuery: BracketQueryValue | undefined,
): BracketQueryRecord[] => {
  const groups = isBracketQueryRecord(combinatorQuery) ? Object.entries(combinatorQuery) : [];
  if (
    !groups.length ||
    groups.some(([key, group]) => !/^\d+$/.test(key) || !isBracketQueryRecord(group))
  ) {
    throw makeError({
      status: 400,
      message: `'${combinator}' requires indexed children, e.g. ${combinator}[0][field]`,
    });
  }
  // Every group can carry its own relation subqueries, so an unbounded list buys unbounded database
  // work off one URL. Bounded for the same reason the nesting depth is.
  if (groups.length > MAX_COMBINATOR_GROUPS) {
    throw makeError({
      status: 400,
      message: `'${combinator}' accepts at most ${MAX_COMBINATOR_GROUPS} groups, got ${groups.length}`,
    });
  }
  return groups
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, group]) => group as BracketQueryRecord);
};
