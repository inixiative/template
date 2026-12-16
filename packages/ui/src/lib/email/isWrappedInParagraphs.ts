/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const isWrappedInParagraphs = (html: string): boolean => /^\s*<p[\s>]/i.test(html);
