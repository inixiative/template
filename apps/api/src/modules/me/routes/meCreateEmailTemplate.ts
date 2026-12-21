/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { createRoute } from '#/lib/routeTemplates';
import { emailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateCreate.schema';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meCreateEmailTemplateRoute = createRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  bodySchema: emailTemplateCreateBodySchema,
  responseSchema: emailTemplateReadResponseSchema,
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
