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
      preview: 'Email preview',
      rendering: 'Rendering…',
      updating: 'Updating · Previous preview',
      sample: 'Sample data',
      empty: 'Add MJML to preview this email.',
      noSubject: 'No subject',
      findings: 'Preview findings',
      error: 'Error',
      warning: 'Warning',
      templates: 'Email templates',
      description: 'Preview uses sample data. Save to keep your changes after reloading.',
      inherited: 'Inherited',
      readOnly: 'Read only',
      unavailable: 'Cannot load the fields for this template.',
      loading: 'Loading fields…',
      none: 'No email templates found.',
      shared: 'Changes to shared components can affect other emails.',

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
