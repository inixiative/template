/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */

import { eachMarkerAt } from '@template/email/render/conditionParser/eachMarkerAt';
import { END, END_EACH, IF } from '@template/email/render/conditionParser/grammar';
import {
  nextStructuralToken,
  type StructuralBlockKind,
} from '@template/email/render/conditionParser/nextStructuralToken';
import { ruleMarkerAt } from '@template/email/render/conditionParser/ruleMarkerAt';

export type EachBodyEnd =
  | { kind: 'closed'; end: number }
  | { kind: 'unterminated' }
  | { kind: 'malformed' };

export const findEachBodyEnd = (content: string, bodyStart: number): EachBodyEnd => {
  const stack: StructuralBlockKind[] = ['each'];
  let i = bodyStart;

  while (stack.length > 0) {
    const token = nextStructuralToken(content, i);
    if (!token) return { kind: 'unterminated' };

    if (!token.isClose) {
      stack.push(token.kind);
      if (token.kind === 'if') {
        const marker = ruleMarkerAt(content, token.index, IF);
        i = marker ? marker.next : token.index + IF.length;
      } else {
        const marker = eachMarkerAt(content, token.index);
        if (!marker) return { kind: 'malformed' };
        i = marker.next;
      }
      continue;
    }

    if (stack.at(-1) !== token.kind) return { kind: 'malformed' };
    stack.pop();
    i = token.index + (token.kind === 'if' ? END.length : END_EACH.length);
    if (stack.length === 0) return { kind: 'closed', end: i };
  }

  return { kind: 'closed', end: i };
};
