/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateCreate.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const organizationCreateEmailTemplateRoute = createRoute({
  model: Modules.organization,
  submodel: Modules.emailTemplate,
  bodySchema: emailTemplateCreateBodySchema,
  responseSchema: emailTemplateReadResponseSchema,
  middleware: [validateSubmodelPermission('create')],
});
