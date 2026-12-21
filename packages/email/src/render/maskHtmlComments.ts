/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;

export const maskHtmlComments = (source: string): string =>
  source.replace(HTML_COMMENT_PATTERN, (comment) => ' '.repeat(comment.length));
