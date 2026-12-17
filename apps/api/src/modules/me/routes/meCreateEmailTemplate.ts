/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { createRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateCreate.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meCreateEmailTemplateRoute = createRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  bodySchema: emailTemplateCreateBodySchema,
  responseSchema: emailTemplateReadResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
