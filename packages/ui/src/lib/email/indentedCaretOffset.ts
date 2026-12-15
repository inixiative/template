/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const indentedCaretOffset = (
  snippet: string,
  caretOffset: number,
  caretLineIndent: string,
): number => {
  const newlinesBefore = snippet.slice(0, caretOffset).split('\n').length - 1;
  return caretOffset + newlinesBefore * caretLineIndent.length;
};
