/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateLensQuerySchema } from '#/modules/emailTemplate/schemas/emailTemplateLens.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meLensEmailTemplateRoute = readRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'lens',
  query: emailTemplateLensQuerySchema,
  responseSchema: lensResponseSchema,
  description:
    'The authoring lens for an email of the signed-in user: narrowed projection, owner-scoped sourceValues, and facet decoration.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
