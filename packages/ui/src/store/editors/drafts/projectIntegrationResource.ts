/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { ProjectIntegrationResourceEditorDraft } from '@template/ui/store/editors/registry';

export const emptyProjectIntegrationResourceDraft = (): ProjectIntegrationResourceEditorDraft => ({
  integrationResourceId: '',
});
