/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
import { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';

export type GuardedToken = { path: string; fallback: string; end: number };

const guardedPathOf = (rule: unknown): string | null => {
  const all = (rule as { all?: unknown } | undefined)?.all;
  if (!Array.isArray(all)) return null;
  const field = (all[0] as { field?: unknown } | undefined)?.field;
  return typeof field === 'string' ? field : null;
};

export const readTokenGuardedByPresenceCheck = (
  source: string,
  at: number,
): GuardedToken | null => {
  const block = parseIfBlock(source, at);
  if (!block || block.branches.length !== 2) return null;
  const [then, otherwise] = block.branches;
  const path = guardedPathOf(then?.rule);
  if (!path || otherwise?.kind !== 'else') return null;
  try {
    if (source.slice(at, block.end) !== tokenGuardedByPresenceCheck(path, otherwise.body))
      return null;
  } catch {
    return null;
  }
  return { path, fallback: otherwise.body, end: block.end };
};
