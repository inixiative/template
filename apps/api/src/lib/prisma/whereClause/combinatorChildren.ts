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

const MAX_COMBINATOR_CHILDREN = 25;

// `{ '0': …, '1': … }` → ordered array. The wire carries combinator siblings under numeric
// segments and the parse yields numeric-STRING keys, never a real array, so order comes from
// the key rather than insertion.
export const combinatorChildren = (
  combinator: string,
  value: BracketQueryValue | undefined,
): BracketQueryRecord[] => {
  const entries = isBracketQueryRecord(value) ? Object.entries(value) : [];
  if (
    !entries.length ||
    entries.some(([key, child]) => !/^\d+$/.test(key) || !isBracketQueryRecord(child))
  ) {
    throw makeError({
      status: 400,
      message: `'${combinator}' requires indexed children, e.g. ${combinator}[0][field]`,
    });
  }
  // Every group is its own relation subquery, so an unbounded list buys unbounded database
  // work off one URL. Bounded for the same reason the nesting depth is.
  if (entries.length > MAX_COMBINATOR_CHILDREN) {
    throw makeError({
      status: 400,
      message: `'${combinator}' accepts at most ${MAX_COMBINATOR_CHILDREN} groups, got ${entries.length}`,
    });
  }
  return entries
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, child]) => child as BracketQueryRecord);
};
