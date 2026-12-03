/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorContext } from '@template/ui/lib/email/editorContextAt';

export const canWrapAsSlot = (context: EditorContext): boolean => context.componentSlug !== null;
