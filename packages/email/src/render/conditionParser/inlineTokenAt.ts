/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import {
  type DatetimeToken,
  datetimeTokenAt,
} from '@template/email/render/conditionParser/datetimeTokenAt';
import {
  type ExpressionToken,
  expressionTokenAt,
} from '@template/email/render/conditionParser/expressionTokenAt';
import { CATEGORIZE, DATETIME, VALUE } from '@template/email/render/conditionParser/grammar';

export type InlineToken = { kind: 'datetime'; token: DatetimeToken } | ExpressionToken;

const INLINE_PREFIXES = [DATETIME, VALUE, CATEGORIZE] as const;

export const inlineTokenAt = (content: string, start: number): InlineToken | null => {
  if (content.startsWith(DATETIME, start)) {
    const token = datetimeTokenAt(content, start);
    return token ? { kind: 'datetime', token } : null;
  }
  if (content.startsWith(VALUE, start) || content.startsWith(CATEGORIZE, start)) {
    return expressionTokenAt(content, start);
  }
  return null;
};

export const inlineTokenEnd = (token: InlineToken): number =>
  token.kind === 'datetime' ? token.token.end : token.end;

export const inlineTokenStart = (token: InlineToken): number =>
  token.kind === 'datetime' ? token.token.start : token.start;

export const nextInlineTokenIndex = (content: string, from: number): number => {
  let earliest = -1;
  for (const prefix of INLINE_PREFIXES) {
    const idx = content.indexOf(prefix, from);
    if (idx !== -1 && (earliest === -1 || idx < earliest)) earliest = idx;
  }
  return earliest;
};

export const inlineTokensIn = (text: string): InlineToken[] => {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const at = nextInlineTokenIndex(text, cursor);
    if (at === -1) break;
    const token = inlineTokenAt(text, at);
    if (token) {
      tokens.push(token);
      cursor = inlineTokenEnd(token);
    } else {
      cursor = at + 2;
    }
  }
  return tokens;
};
