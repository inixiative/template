/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { DEFAULT_MJML_SKELETON } from '@template/ui/lib/email/defaultMjmlSkeleton';
import type { EmailTemplateFormState } from '@template/ui/lib/email/emailTemplateFormState';

export const EMPTY_EMAIL_TEMPLATE_FORM_STATE: EmailTemplateFormState = {
  id: '',
  name: '',
  slug: '',
  locale: 'en',
  kind: 'activity',
  subject: '',
  mjml: DEFAULT_MJML_SKELETON,
};
