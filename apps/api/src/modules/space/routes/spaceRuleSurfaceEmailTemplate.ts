/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailTemplateRuleSurfaceResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRuleSurface.schema';
import { emailTemplateTenantRuleSurfaceBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateTenantRuleSurface.schema';
import { Modules } from '#/modules/modules';

export const spaceRuleSurfaceEmailTemplateRoute = actionRoute({
  model: Modules.space,
  submodel: Modules.emailTemplate,
  action: 'ruleSurface',
  bodySchema: emailTemplateTenantRuleSurfaceBodySchema,
  responseSchema: emailTemplateRuleSurfaceResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'The fields an email of this space may read, for the variable picker and condition builder.',
});
