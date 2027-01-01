/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { DatetimeToken } from '@template/email/render/conditionParser/datetimeTokenAt';
import type { ExpressionToken } from '@template/email/render/conditionParser/expressionTokenAt';
import {
  inlineTokenEnd,
  inlineTokenStart,
  inlineTokensIn,
} from '@template/email/render/conditionParser/inlineTokenAt';

export type TextSegmentVisitor = {
  text: (slice: string, from: number) => void;
  datetime?: (token: DatetimeToken) => void;
  expression?: (token: ExpressionToken) => void;
};

export const visitTextSegments = (content: string, visitor: TextSegmentVisitor): void => {
  const tokens = inlineTokensIn(content);
  if (tokens.length === 0) {
    visitor.text(content, 0);
    return;
  }
  let cursor = 0;
  for (const token of tokens) {
    const start = inlineTokenStart(token);
    if (start > cursor) visitor.text(content.slice(cursor, start), cursor);
    if (token.kind === 'datetime') visitor.datetime?.(token.token);
    else visitor.expression?.(token);
    cursor = inlineTokenEnd(token);
  }
  if (cursor < content.length) visitor.text(content.slice(cursor), cursor);
};
