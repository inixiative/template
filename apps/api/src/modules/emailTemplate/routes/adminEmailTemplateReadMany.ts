/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { adminEmailTemplateReadManyQuerySchema } from '#/modules/emailTemplate/schemas/adminEmailTemplateReadMany.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplateReadManyRoute = readRoute({
  model: Modules.emailTemplate,
  many: true,
  paginate: true,
  admin: true,
  query: adminEmailTemplateReadManyQuerySchema,
  filterLens: { parent: lensFor('EmailTemplate') },
  responseSchema: emailTemplateReadResponseSchema,
  description:
    "The emails one platform tier holds (default or admin). The tiers never share a slug, so every row is the tier's own.",
});
