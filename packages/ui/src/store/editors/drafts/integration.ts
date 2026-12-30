/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { IntegrationEditorDraft } from '@template/ui/store/editors/registry';

export const emptyIntegrationDraft = (): IntegrationEditorDraft => ({
  name: '',
  provider: null,
});
