/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import { bareWordAt } from '@template/email/render/conditionParser/bareWordAt';
import { findJsonEnd } from '@template/email/render/conditionParser/findJsonEnd';
import { isPlainObject } from 'es-toolkit';

export const quotedStringAt = (
  content: string,
  start: number,
): { value?: string; error?: string; next: number } | null => {
  let i = start + 1;
  let inEscape = false;
  while (i < content.length) {
    const ch = content[i];
    if (inEscape) {
      inEscape = false;
      i++;
      continue;
    }
    if (ch === '\\') {
      inEscape = true;
      i++;
      continue;
    }
    if (ch === '"') {
      try {
        return { value: JSON.parse(content.slice(start, i + 1)) as string, next: i + 1 };
      } catch (err) {
        return { error: (err as SyntaxError).message, next: i + 1 };
      }
    }
    i++;
  }
  return null;
};

export const consumeUnseparatedTrailingText = (
  content: string,
  cursor: number,
  label: string,
  errors: string[],
): number => {
  const { value, next } = bareWordAt(content, cursor);
  if (!value) return cursor;
  errors.push(`has unexpected "${value}" immediately after ${label}`);
  return next;
};

export const readJsonObject = (
  content: string,
  start: number,
  label: string,
  errors: string[],
): { value?: Record<string, unknown>; next: number } | null => {
  const braceEnd = findJsonEnd(content, start);
  if (braceEnd === -1) {
    const close = content.indexOf('}}', start);
    if (close === -1) return null;
    errors.push(`${label} JSON never closes`);
    return { next: close };
  }
  let value: Record<string, unknown> | undefined;
  try {
    const parsed = JSON.parse(content.slice(start, braceEnd + 1)) as unknown;
    if (!isPlainObject(parsed)) errors.push(`${label} must be a JSON object`);
    else value = parsed as Record<string, unknown>;
  } catch (err) {
    errors.push(`has invalid ${label} JSON: ${(err as SyntaxError).message}`);
  }
  return {
    value,
    next: consumeUnseparatedTrailingText(content, braceEnd + 1, label, errors),
  };
};

export const readQuotedString = (
  content: string,
  start: number,
  label: string,
  errors: string[],
): { value?: string; next: number } | null => {
  const parsed = quotedStringAt(content, start);
  if (!parsed) {
    const close = content.indexOf('}}', start);
    if (close === -1) return null;
    errors.push(`${label} never closes`);
    return { next: close };
  }
  if (parsed.error) errors.push(`has invalid ${label}: ${parsed.error}`);
  return {
    value: parsed.value,
    next: consumeUnseparatedTrailingText(content, parsed.next, label, errors),
  };
};

export const readJsonValue = (
  content: string,
  start: number,
  label: string,
  errors: string[],
): { hasValue: boolean; value?: unknown; next: number } | null => {
  const ch = content[start];
  if (ch === '{' || ch === '[') {
    const end = findJsonEnd(content, start);
    if (end === -1) {
      const close = content.indexOf('}}', start);
      if (close === -1) return null;
      errors.push(`${label} JSON never closes`);
      return { hasValue: false, next: close };
    }
    try {
      return {
        hasValue: true,
        value: JSON.parse(content.slice(start, end + 1)) as unknown,
        next: consumeUnseparatedTrailingText(content, end + 1, label, errors),
      };
    } catch (err) {
      errors.push(`has invalid ${label} JSON: ${(err as SyntaxError).message}`);
      return {
        hasValue: false,
        next: consumeUnseparatedTrailingText(content, end + 1, label, errors),
      };
    }
  }
  if (ch === '"') {
    const parsed = readQuotedString(content, start, label, errors);
    if (!parsed) return null;
    return { hasValue: parsed.value !== undefined, value: parsed.value, next: parsed.next };
  }
  const { value: word, next } = bareWordAt(content, start);
  if (!word || word.includes('=')) {
    errors.push(`is missing ${label}`);
    return { hasValue: false, next: start };
  }
  try {
    return { hasValue: true, value: JSON.parse(word) as unknown, next };
  } catch {
    errors.push(`has invalid ${label} JSON: ${word}`);
    return { hasValue: false, next };
  }
};

export const skipUnknownAttributeValue = (content: string, valueStart: number): number | null => {
  if (content[valueStart] === '{' || content[valueStart] === '[') {
    const end = findJsonEnd(content, valueStart);
    if (end !== -1) return end + 1;
    const close = content.indexOf('}}', valueStart);
    return close === -1 ? null : close;
  }
  if (content[valueStart] === '"') {
    const quoted = quotedStringAt(content, valueStart);
    if (quoted) return quoted.next;
    const close = content.indexOf('}}', valueStart);
    return close === -1 ? null : close;
  }
  return bareWordAt(content, valueStart).next;
};
