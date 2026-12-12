/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const indentSnippet = (snippet: string, caretLineIndent: string): string =>
  snippet
    .split('\n')
    .map((line, index) => (index === 0 ? line : `${caretLineIndent}${line}`))
    .join('\n');
