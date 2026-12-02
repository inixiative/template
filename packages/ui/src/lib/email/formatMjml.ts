/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { tokenizeMjmlForFormatting } from '@template/ui/lib/email/tokenizeMjmlForFormatting';

const INDENT = '  ';

const DEDENTING_KINDS = new Set(['close', 'blockClose', 'blockElse']);

const INDENTING_KINDS = new Set(['open', 'blockOpen', 'blockElse']);

export const formatMjml = (source: string): string => {
  const tokens = tokenizeMjmlForFormatting(source).filter(
    (token) => token.kind !== 'text' || token.text.trim() !== '',
  );
  const lines: string[] = [];
  let depth = 0;

  for (const token of tokens) {
    if (DEDENTING_KINDS.has(token.kind)) depth = Math.max(0, depth - 1);
    const text = token.kind === 'verbatim' ? token.text.trimStart() : token.text.trim();
    lines.push(INDENT.repeat(depth) + text);
    if (INDENTING_KINDS.has(token.kind)) depth += 1;
  }

  return lines.join('\n');
};
