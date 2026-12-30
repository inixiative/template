/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { IntegrationResourceEditorDraft } from '@template/ui/store/editors/registry';

export const emptyIntegrationResourceDraft = (): IntegrationResourceEditorDraft => ({
  name: '',
  kind: '',
  externalId: '',
});
