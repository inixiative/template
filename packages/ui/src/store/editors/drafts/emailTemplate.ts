/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { EmailTemplateEditorDraft } from '@template/ui/store/editors/registry';

export const emptyEmailTemplateDraft = (): EmailTemplateEditorDraft => ({
  slug: '',
  name: '',
  locale: 'en',
  kind: 'activity',
  subject: '',
  mjml: '<mjml>\n  <mj-body>\n    <mj-section>\n      <mj-column>\n        <mj-text>Hello!</mj-text>\n      </mj-column>\n    </mj-section>\n  </mj-body>\n</mjml>',
  inheritToSpaces: true,
});
