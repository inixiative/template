/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateLens.schema';
import { Modules } from '#/modules/modules';

export const organizationLensEmailTemplateRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'lens',
  query: emailTemplateLensQuerySchema,
  responseSchema: lensResponseSchema,
  description:
    'The authoring lens for an email of this organization: narrowed projection, owner-scoped sourceValues, and facet decoration.',
});
