/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const tagAttributePattern = (name: string): RegExp =>
  new RegExp(`(\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
