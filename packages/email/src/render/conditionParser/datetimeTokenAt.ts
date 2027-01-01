/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { bareWordAt } from '@template/email/render/conditionParser/bareWordAt';
import { DATETIME, TOKEN_PATH_PATTERN } from '@template/email/render/conditionParser/grammar';
import { nextMarkerAttribute } from '@template/email/render/conditionParser/nextMarkerAttribute';
import { skipWhitespace } from '@template/email/render/conditionParser/skipWhitespace';
import {
  readJsonObject,
  readQuotedString,
  skipUnknownAttributeValue,
} from '@template/email/render/conditionParser/tokenValueReaders';

export type DatetimeTarget =
  | { kind: 'path'; path: string }
  | { kind: 'now' }
  | { kind: 'literal'; value: string }
  | { kind: 'expr'; expr: Record<string, unknown> };

export type DatetimeToken = {
  start: number;
  end: number;
  raw: string;
  target?: DatetimeTarget;
  offset?: Record<string, unknown>;
  format?: string;
  timeZone?: string;
  errors?: string[];
};

export const datetimeTokenAt = (content: string, start: number): DatetimeToken | null => {
  if (!content.startsWith(DATETIME, start)) return null;

  let cursor = skipWhitespace(content, start + DATETIME.length);
  if (cursor >= content.length) return null;

  const errors: string[] = [];
  let target: DatetimeTarget | undefined;

  if (content.slice(cursor, cursor + 2) === '}}') {
    errors.push('is missing a target');
  } else if (content[cursor] === '{') {
    const parsed = readJsonObject(content, cursor, 'date expression', errors);
    if (!parsed) return null;
    if (parsed.value) target = { kind: 'expr', expr: parsed.value };
    cursor = parsed.next;
  } else if (content[cursor] === '"') {
    const parsed = readQuotedString(content, cursor, 'date literal', errors);
    if (!parsed) return null;
    if (parsed.value !== undefined) target = { kind: 'literal', value: parsed.value };
    cursor = parsed.next;
  } else {
    const { value: word, next } = bareWordAt(content, cursor);
    if (word === 'now') {
      target = { kind: 'now' };
      cursor = next;
    } else if (TOKEN_PATH_PATTERN.test(word)) {
      target = { kind: 'path', path: word };
      cursor = next;
    } else if (word.includes('=')) {
      errors.push('is missing a target');
    } else {
      errors.push(`has an invalid target: ${word}`);
      cursor = next;
    }
  }

  let offset: Record<string, unknown> | undefined;
  let format: string | undefined;
  let timeZone: string | undefined;
  const seenAttributes = new Set<string>();

  while (true) {
    const step = nextMarkerAttribute(content, cursor);
    if (!step) return null;
    if (step.kind === 'end') {
      return {
        start,
        end: step.end,
        raw: content.slice(start, step.end),
        target,
        offset,
        format,
        timeZone,
        errors: errors.length > 0 ? errors : undefined,
      };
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

    if (attributeName === 'format') {
      if (content[valueStart] !== '"') {
        const { value, next } = bareWordAt(content, valueStart);
        errors.push(`format= must be a double-quoted string, got "${value}"`);
        cursor = next;
        continue;
      }
      const parsed = readQuotedString(content, valueStart, 'format= string', errors);
      if (!parsed) return null;
      if (!isDuplicate && parsed.value !== undefined) format = parsed.value;
      cursor = parsed.next;
      continue;
    }

    if (attributeName === 'offset') {
      if (content[valueStart] !== '{') {
        const { value, next } = bareWordAt(content, valueStart);
        errors.push(`offset= must be a JSON object, got "${value}"`);
        cursor = next;
        continue;
      }
      const parsed = readJsonObject(content, valueStart, 'offset=', errors);
      if (!parsed) return null;
      if (!isDuplicate && parsed.value !== undefined) offset = parsed.value;
      cursor = parsed.next;
      continue;
    }

    if (attributeName === 'tz') {
      const { value, next } = bareWordAt(content, valueStart);
      if (!value) errors.push('tz= attribute is missing a value');
      else if (!isDuplicate) timeZone = value;
      cursor = next;
      continue;
    }

    errors.push(`has unknown ${attributeName}= attribute`);
    const afterUnknown = skipUnknownAttributeValue(content, valueStart);
    if (afterUnknown === null) return null;
    cursor = afterUnknown;
  }
};
