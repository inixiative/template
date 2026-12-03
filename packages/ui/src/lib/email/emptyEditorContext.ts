/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorContext } from '@template/ui/lib/email/editorContextAt';

export const EMPTY_EDITOR_CONTEXT: EditorContext = {
  componentSlug: null,
  slotName: null,
  isSlotDefault: false,
  slotMarker: null,
};
