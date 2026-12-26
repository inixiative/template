/**
 * @atlas
 * @kind constant
 * @partOf feature:email
 * @uses primitive:shared
 */
import { defineLocalization } from '@template/shared/localization';

export const emailPreviewDrawer = defineLocalization({
  id: 'ui.emailPreviewDrawer',
  locales: {
    en: {
      preview: 'Preview',
      open: 'Open preview',
      collapse: 'Collapse preview',
      sample: 'Sample data',
      reset: 'Reset sample',
      note: 'These values are for preview only. Saving the email leaves them out.',
      invalid: 'Correct the highlighted sample fields to preview this email.',
      unavailable: 'No editable fields are available for this template.',
      object: 'JSON object',
      array: 'JSON array',
      system: 'Provided by the system',
      custom: 'Custom sample',
    },
  },
});
