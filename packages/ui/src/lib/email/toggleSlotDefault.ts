/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorContext } from '@template/ui/lib/email/editorContextAt';
import { slotMarkerText } from '@template/ui/lib/email/slotMarkerText';

export const toggleSlotDefault = (doc: string, context: EditorContext): string => {
  if (!context.slotName || !context.slotMarker) return doc;
  const marker = slotMarkerText(context.slotName, !context.isSlotDefault);
  return doc.slice(0, context.slotMarker.from) + marker + doc.slice(context.slotMarker.to);
};
