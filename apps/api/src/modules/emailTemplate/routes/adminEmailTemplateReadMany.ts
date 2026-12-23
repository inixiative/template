/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplateReadManyRoute = readRoute({
  model: Modules.emailTemplate,
  many: true,
  paginate: true,
  admin: true,
  filterLens: { parent: lensFor('EmailTemplate') },
  responseSchema: emailTemplateReadResponseSchema,
  description: 'Lists email templates across all owners (filter via searchFields).',
});
