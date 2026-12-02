/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { markerStartContainingOffset } from '@template/ui/lib/email/markerStartContainingOffset';
import { snapOutOfMarkup } from '@template/ui/lib/email/snapOutOfMarkup';
import { tagContainingOffset } from '@template/ui/lib/email/tagContainingOffset';

const markupStartAt = (doc: string, offset: number): number => {
  if (offset <= 0) return offset;
  const tag = tagContainingOffset(doc, offset);
  if (tag) return tag.from;
  return markerStartContainingOffset(doc, offset);
};

export const expandOverMarkup = (
  doc: string,
  from: number,
  to: number,
): { from: number; to: number } => ({
  from: markupStartAt(doc, from),
  to: snapOutOfMarkup(doc, to),
});
