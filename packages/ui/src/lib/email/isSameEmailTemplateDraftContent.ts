/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplateFormState } from '@template/ui/lib/email/emailTemplateFormState';

export const isSameEmailTemplateDraftContent = (
  first: EmailTemplateFormState,
  second: EmailTemplateFormState,
): boolean =>
  first.name === second.name &&
  first.slug === second.slug &&
  first.subject === second.subject &&
  first.kind === second.kind &&
  first.mjml === second.mjml;
