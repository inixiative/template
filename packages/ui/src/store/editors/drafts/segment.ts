/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { SegmentEditorDraft } from '@template/ui/store/editors/registry';

export const emptySegmentDraft = (): SegmentEditorDraft => ({
  name: '',
  description: '',
  type: 'dynamic',
  conditions: { all: [] },
});
