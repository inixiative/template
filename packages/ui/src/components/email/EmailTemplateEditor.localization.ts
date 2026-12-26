/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { defineLocalization } from '@template/shared/localization';

export const emailTemplateEditor = defineLocalization({
  id: 'ui.emailTemplateEditor',
  locales: {
    en: {
      subject: 'Subject',
      body: 'MJML body',
      clear: 'Clear',
      save: 'Save',
      saving: 'Saving…',
      failed: 'Could not save this email. Check your changes and try again.',
      draft: 'Draft',
      missingSelection:
        'Field not inserted. Place the cursor in the body and choose the field again.',
      selection: 'Place the cursor in the body to insert a field.',
    },
  },
});
