/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import type { Categorization, ValueExpression } from '@inixiative/json-rules';
import { bareWordAt } from '@template/email/render/conditionParser/bareWordAt';
import { CATEGORIZE, VALUE } from '@template/email/render/conditionParser/grammar';
import { nextMarkerAttribute } from '@template/email/render/conditionParser/nextMarkerAttribute';
import { skipWhitespace } from '@template/email/render/conditionParser/skipWhitespace';
import {
  readJsonObject,
  readJsonValue,
  readQuotedString,
  skipUnknownAttributeValue,
} from '@template/email/render/conditionParser/tokenValueReaders';

type ExpressionTokenBase = {
  start: number;
  end: number;
  raw: string;
  join?: string;
  errors?: string[];
};

export type ValueToken = ExpressionTokenBase & {
  kind: 'value';
  hasExpression: boolean;
  expression?: ValueExpression;
};

export type CategorizeToken = ExpressionTokenBase & {
  kind: 'categorize';
  categorization?: Categorization;
};

export type ExpressionToken = ValueToken | CategorizeToken;

export const expressionTokenLabel = (token: ExpressionToken): string =>
  token.kind === 'value' ? '{{value}}' : '{{categorize}}';

export const expressionTokenAt = (content: string, start: number): ExpressionToken | null => {
  let kind: 'value' | 'categorize' | null = null;
  if (content.startsWith(VALUE, start)) kind = 'value';
  else if (content.startsWith(CATEGORIZE, start)) kind = 'categorize';
  if (!kind) return null;

  const prefix = kind === 'value' ? VALUE : CATEGORIZE;
  let cursor = skipWhitespace(content, start + prefix.length);
  if (cursor >= content.length) return null;

  const errors: string[] = [];
  let hasExpression = false;
  let expression: ValueExpression | undefined;
  let categorization: Categorization | undefined;

  if (content.slice(cursor, cursor + 2) === '}}') {
    errors.push(kind === 'value' ? 'is missing an expression' : 'is missing a categorization');
  } else if (kind === 'value') {
    const parsed = readJsonValue(content, cursor, 'value expression', errors);
    if (!parsed) return null;
    hasExpression = parsed.hasValue;
    if (parsed.hasValue) expression = parsed.value as ValueExpression;
    cursor = parsed.next;
  } else if (content[cursor] === '{') {
    const parsed = readJsonObject(content, cursor, 'categorization', errors);
    if (!parsed) return null;
    if (parsed.value !== undefined) categorization = parsed.value as Categorization;
    cursor = parsed.next;
  } else {
    const { value: word, next } = bareWordAt(content, cursor);
    if (word.includes('=')) {
      errors.push('is missing a categorization');
    } else {
      errors.push(`categorization must be a JSON object, got "${word}"`);
      cursor = next;
    }
  }

  let join: string | undefined;
  const seenAttributes = new Set<string>();

  while (true) {
    const step = nextMarkerAttribute(content, cursor);
    if (!step) return null;
    if (step.kind === 'end') {
      const base: ExpressionTokenBase = {
        start,
        end: step.end,
        raw: content.slice(start, step.end),
        ...(join !== undefined ? { join } : {}),
        ...(errors.length > 0 ? { errors } : {}),
      };
      return kind === 'value'
        ? { ...base, kind: 'value', hasExpression, expression }
        : { ...base, kind: 'categorize', categorization };
    }
    if (step.kind === 'malformed') {
      errors.push(`has malformed attribute "${step.value}" (expected name=value)`);
      cursor = step.next;
      continue;
    }

    const { name: attributeName, valueStart } = step;
    const isDuplicate = seenAttributes.has(attributeName);
    if (isDuplicate) errors.push(`has duplicate ${attributeName}= attribute`);
    seenAttributes.add(attributeName);

    if (attributeName === 'join') {
      if (content[valueStart] !== '"') {
        const { value, next } = bareWordAt(content, valueStart);
        errors.push(`join= must be a double-quoted string, got "${value}"`);
        cursor = next;
        continue;
      }
      const parsed = readQuotedString(content, valueStart, 'join= string', errors);
      if (!parsed) return null;
      if (!isDuplicate && parsed.value !== undefined) join = parsed.value;
      cursor = parsed.next;
      continue;
    }

    errors.push(`has unknown ${attributeName}= attribute`);
    const afterUnknown = skipUnknownAttributeValue(content, valueStart);
    if (afterUnknown === null) return null;
    cursor = afterUnknown;
  }
};
