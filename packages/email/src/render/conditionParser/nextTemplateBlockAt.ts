/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { EACH, IF } from '@template/email/render/conditionParser/grammar';
import {
  inlineTokenAt,
  inlineTokenEnd,
  nextInlineTokenIndex,
} from '@template/email/render/conditionParser/inlineTokenAt';

export type NextTemplateBlock = { kind: 'if' | 'each'; openIdx: number };

export const nextTemplateBlockAt = (content: string, start: number): NextTemplateBlock | null => {
  let cursor = start;
  while (cursor < content.length) {
    const ifIdx = content.indexOf(IF, cursor);
    const eachIdx = content.indexOf(EACH, cursor);
    const inlineIdx = nextInlineTokenIndex(content, cursor);
    if (ifIdx === -1 && eachIdx === -1) return null;

    const blockIdx = eachIdx === -1 || (ifIdx !== -1 && ifIdx < eachIdx) ? ifIdx : eachIdx;

    if (inlineIdx !== -1 && inlineIdx < blockIdx) {
      const token = inlineTokenAt(content, inlineIdx);
      cursor = token ? inlineTokenEnd(token) : inlineIdx + 2;
      continue;
    }

    return { kind: blockIdx === eachIdx ? 'each' : 'if', openIdx: blockIdx };
  }
  return null;
};
