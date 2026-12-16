/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { InsertPoint } from '@template/ui/lib/email/emailBlockTypes';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';

export const insertEmailBlock = (mjml: string, point: InsertPoint, leafSource: string): string => {
  const source = point.isSectionWrapped
    ? `<mj-section><mj-column>${leafSource}</mj-column></mj-section>`
    : leafSource;
  return spliceSourceRange(mjml, { from: point.at, to: point.at }, `\n${source}`);
};
