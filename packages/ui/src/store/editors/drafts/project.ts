/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { ProjectEditorDraft } from '@template/ui/store/editors/registry';

export const emptyProjectDraft = (): ProjectEditorDraft => ({
  name: '',
  description: '',
});
