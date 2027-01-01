/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
const CLOSING_DELIMITER: Record<string, string> = { '{': '}', '[': ']' };

export const findJsonEnd = (str: string, start: number): number => {
  const open = str[start];
  const close = open ? CLOSING_DELIMITER[open] : undefined;
  if (!close) return -1;
  let depth = 0;
  let inString = false;
  let inEscape = false;
  for (let i = start; i < str.length; i++) {
    const ch = str[i];
    if (inEscape) {
      inEscape = false;
      continue;
    }
    if (ch === '\\' && inString) {
      inEscape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
};
