/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplate } from '@template/db/generated/client/client';
import type { EmailOwnerRef } from '@template/email/render/owner';

export type EmailTemplateLibraryRow = EmailTemplate & { ownership: 'own' | 'inherited' };

export const emailTemplateLibraryRows = (
  templates: EmailTemplate[],
  owner: EmailOwnerRef,
): EmailTemplateLibraryRow[] =>
  templates.map((template) => ({
    ...template,
    ownership: template.ownerModel === owner.ownerModel ? 'own' : 'inherited',
  }));
