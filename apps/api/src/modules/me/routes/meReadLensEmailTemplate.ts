/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { readRoute } from '#/lib/routeTemplates';
import { lensResponseSchema } from '#/lib/routeTemplates/lensResponseSchema';
import { emailTemplateReadLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateReadLens.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadLensEmailTemplateRoute = readRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'readLens',
  query: emailTemplateReadLensQuerySchema,
  responseSchema: lensResponseSchema,
  description:
    'The authoring lens for an email of the signed-in user: narrowed projection, owner-scoped sourceValues, and facet decoration.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
