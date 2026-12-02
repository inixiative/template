/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';

export type EmailLibraryRow = {
  id: string;
  slug: string;
  label: string;
  locale: string;
  tier: EmailTemplateListRow['tier'];
};

export const emailLibraryRow = (template: EmailTemplateListRow): EmailLibraryRow => ({
  id: template.id,
  slug: template.slug,
  label: template.name,
  locale: template.locale,
  tier: template.tier,
});
