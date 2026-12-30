/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { TokenEditorDraft } from '@template/ui/store/editors/registry';

export const emptyTokenDraft = (): TokenEditorDraft => ({
  name: '',
  role: 'owner',
  expiresAt: null,
});
