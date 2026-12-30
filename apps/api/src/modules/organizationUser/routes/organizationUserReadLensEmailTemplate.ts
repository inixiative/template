/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { readRoute } from '#/lib/routeTemplates';
import { lensResponseSchema } from '#/lib/routeTemplates/lensResponseSchema';
import { emailTemplateReadLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateReadLens.schema';
import { Modules } from '#/modules/modules';

export const organizationUserReadLensEmailTemplateRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'readLens',
  query: emailTemplateReadLensQuerySchema,
  responseSchema: lensResponseSchema,
  description:
    'The authoring lens for an email of this organization member: narrowed projection, owner-scoped sourceValues, and facet decoration.',
});
