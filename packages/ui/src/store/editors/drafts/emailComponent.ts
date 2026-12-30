/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { EmailComponentEditorDraft } from '@template/ui/store/editors/registry';

export const emptyEmailComponentDraft = (): EmailComponentEditorDraft => ({
  slug: '',
  locale: 'en',
  mjml: '<mj-section>\n  <mj-column>\n    <mj-text>Reusable section</mj-text>\n  </mj-column>\n</mj-section>',
  inheritToSpaces: true,
});
