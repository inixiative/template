/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
const COMMENT = /<!--[\s\S]*?-->/g;

export const maskHtmlComments = (source: string): string =>
  source.replace(COMMENT, (comment) => ' '.repeat(comment.length));
