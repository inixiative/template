/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { tagContainingOffset } from '@template/ui/lib/email/tagContainingOffset';

export const snapOutOfTag = (doc: string, offset: number): number => {
  if (offset <= 0) return offset;
  const tag = tagContainingOffset(doc, offset);
  return tag && tag.to !== -1 ? tag.to : offset;
};
