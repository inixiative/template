/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailTemplateRuleSurfaceResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRuleSurface.schema';
import { emailTemplateTenantRuleSurfaceBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateTenantRuleSurface.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meRuleSurfaceEmailTemplateRoute = actionRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  action: 'ruleSurface',
  bodySchema: emailTemplateTenantRuleSurfaceBodySchema,
  responseSchema: emailTemplateRuleSurfaceResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'The fields an email of you may read, for the variable picker and condition builder.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
