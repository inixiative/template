/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { createRoute, polymorphicBodyRefinement } from '#/lib/routeTemplates';
import { adminEmailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/adminEmailTemplateCreate.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplateCreateRoute = createRoute({
  model: Modules.emailTemplate,
  admin: true,
  bodySchema: adminEmailTemplateCreateBodySchema,
  bodyRefinement: polymorphicBodyRefinement('EmailTemplate', 'ownerModel'),
  responseSchema: emailTemplateReadResponseSchema,
});
