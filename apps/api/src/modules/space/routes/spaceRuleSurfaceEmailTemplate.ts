/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailTemplateOwnerRuleSurfaceBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateOwnerRuleSurface.schema';
import { emailTemplateRuleSurfaceResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRuleSurface.schema';
import { Modules } from '#/modules/modules';

export const spaceRuleSurfaceEmailTemplateRoute = actionRoute({
  model: Modules.space,
  submodel: Modules.emailTemplate,
  action: 'ruleSurface',
  bodySchema: emailTemplateOwnerRuleSurfaceBodySchema,
  responseSchema: emailTemplateRuleSurfaceResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'The fields an email of this space may read, for the variable picker and condition builder.',
});
