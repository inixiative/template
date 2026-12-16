/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { markerEnd } from '@template/email/render/authoring';
import { markerStartContainingOffset } from '@template/ui/lib/email/markerStartContainingOffset';

export const snapOutOfMarker = (doc: string, offset: number): number => {
  if (offset <= 0) return offset;
  const start = markerStartContainingOffset(doc, offset);
  if (start === offset) return offset;
  const end = markerEnd(doc, start);
  return end === -1 ? offset : end;
};
