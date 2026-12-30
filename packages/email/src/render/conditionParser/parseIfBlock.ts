/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import { datetimeTokenAt } from '@template/email/render/conditionParser/datetimeTokenAt';
import { DATETIME, ELSE, ELSE_IF, END, IF } from '@template/email/render/conditionParser/grammar';
import { ruleMarkerAt } from '@template/email/render/conditionParser/ruleMarkerAt';
import type { Branch, IfBlock } from '@template/email/render/conditionParser/types';

export type ParseIfBlockOptions = {
  unterminated?: 'null' | 'partial';
};

export const parseIfBlock = (
  content: string,
  openIdx: number,
  options?: ParseIfBlockOptions,
): IfBlock | null => {
  const open = ruleMarkerAt(content, openIdx, IF);
  if (!open) return null;

  const branches: Branch[] = [];
  let current: {
    kind: Branch['kind'];
    rule?: Condition;
    ruleError?: string;
    ruleRange?: { from: number; to: number };
    bodyStart: number;
  } = {
    kind: 'if',
    rule: open.rule,
    ruleError: open.ruleError,
    ruleRange: open.ruleRange,
    bodyStart: open.next,
  };
  const closeCurrent = (bodyEnd: number) =>
    branches.push({
      kind: current.kind,
      rule: current.rule,
      ruleError: current.ruleError,
      ...(current.ruleRange ? { ruleRange: current.ruleRange } : {}),
      body: content.slice(current.bodyStart, bodyEnd),
      bodyStart: current.bodyStart,
    });

  let depth = 1;
  let i = open.next;
  while (i < content.length) {
    if (content.startsWith(DATETIME, i)) {
      const token = datetimeTokenAt(content, i);
      if (token) {
        i = token.end;
        continue;
      }
    }
    if (content.startsWith(IF, i)) {
      const nested = ruleMarkerAt(content, i, IF);
      if (nested) {
        depth++;
        i = nested.next;
        continue;
      }
      i += IF.length;
      continue;
    }
    if (content.startsWith(END, i)) {
      depth--;
      if (depth === 0) {
        closeCurrent(i);
        return { branches, end: i + END.length };
      }
      i += END.length;
      continue;
    }
    if (content.startsWith(ELSE_IF, i)) {
      const marker = ruleMarkerAt(content, i, ELSE_IF);
      if (marker) {
        if (depth === 1) {
          closeCurrent(i);
          current = {
            kind: 'elseIf',
            rule: marker.rule,
            ruleError: marker.ruleError,
            ruleRange: marker.ruleRange,
            bodyStart: marker.next,
          };
        }
        i = marker.next;
        continue;
      }
      i += ELSE_IF.length;
      continue;
    }
    if (content.startsWith(ELSE, i)) {
      if (depth === 1) {
        closeCurrent(i);
        current = { kind: 'else', bodyStart: i + ELSE.length };
      }
      i += ELSE.length;
      continue;
    }
    i++;
  }
  if (options?.unterminated === 'partial') {
    closeCurrent(content.length);
    return { branches, end: content.length, unterminated: true };
  }
  return null;
};
