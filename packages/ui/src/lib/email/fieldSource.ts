/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import type { EmailFieldAttrs } from '@template/ui/lib/email/emailEditorDocumentTypes';

export const fieldSource = ({ expr, fallback }: EmailFieldAttrs): string =>
  fallback === null ? `{{${expr}}}` : tokenGuardedByPresenceCheck(expr, fallback);
