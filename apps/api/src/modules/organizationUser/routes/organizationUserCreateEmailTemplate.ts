/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { createRoute } from '#/lib/routeTemplates';
import { emailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateCreate.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const organizationUserCreateEmailTemplateRoute = createRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  bodySchema: emailTemplateCreateBodySchema,
  responseSchema: emailTemplateReadResponseSchema,
});
