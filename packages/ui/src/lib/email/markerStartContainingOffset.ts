/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { markerEnd } from '@template/email/render/authoring';

const containsOffset = (doc: string, open: number, offset: number): boolean => {
  const end = markerEnd(doc, open);
  return end !== -1 && end > offset;
};

export const markerStartContainingOffset = (doc: string, offset: number): number => {
  let open = doc.lastIndexOf('{{', offset - 1);
  while (open > 0) {
    if (containsOffset(doc, open, offset)) return open;
    open = doc.lastIndexOf('{{', open - 1);
  }
  if (open === 0 && containsOffset(doc, 0, offset)) return 0;
  return offset;
};
