/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { isCombinator } from '@template/shared/bracketQuery';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

// A group's own conditions AND together. One condition needs no wrapper. An empty group cannot
// reach here: `combinatorChildren` requires every child to be a record, and every key of a record
// yields a condition.
const allOf = (conditions: Record<string, unknown>[]): Record<string, unknown> =>
  conditions.length === 1 ? (conditions[0] as Record<string, unknown>) : { AND: conditions };

// One transformed record → the conditions it contributes, which the caller ANDs together.
// Combinator children recurse through here rather than being pushed raw, so a grouped leaf gets
// the same orNull treatment a top-level leaf gets.
//
// AND is the ONLY combinator associative with the caller's AND, so it alone flattens into the
// caller's list. Every other combinator contributes exactly one condition, whose arms are each
// group's own conditions AND'd together — flattening OR would turn a union into an
// intersection, silently. The check names AND rather than OR so that a combinator added later
// lands on the correct side by default.
export const whereConditions = (
  record: BracketQueryRecord,
  orNullFields: string[],
): Record<string, unknown>[] => {
  const out: Record<string, unknown>[] = [];

  for (const [key, value] of Object.entries(record)) {
    if (isCombinator(key) && Array.isArray(value)) {
      const children = value as unknown as BracketQueryRecord[];
      if (key === 'AND') {
        for (const child of children) out.push(...whereConditions(child, orNullFields));
      } else {
        out.push({ [key]: children.map((child) => allOf(whereConditions(child, orNullFields))) });
      }
      continue;
    }
    if (orNullFields.includes(key) && value !== null) {
      out.push({ OR: [{ [key]: value }, { [key]: null }] });
    } else {
      out.push({ [key]: value });
    }
  }

  return out;
};
