/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorContext } from '@template/ui/lib/email/editorContextAt';

export const canToggleSlotDefault = (context: EditorContext): boolean =>
  context.componentSlug !== null && context.slotName !== null;
