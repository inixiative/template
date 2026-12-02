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

export const organizationRuleSurfaceEmailTemplateRoute = actionRoute({
  model: Modules.organization,
  submodel: Modules.emailTemplate,
  action: 'ruleSurface',
  bodySchema: emailTemplateOwnerRuleSurfaceBodySchema,
  responseSchema: emailTemplateRuleSurfaceResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'The fields an email of this organization may read, for the variable picker and condition builder.',
});
