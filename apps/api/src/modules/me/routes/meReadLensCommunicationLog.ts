/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadLensCommunicationLogRoute = readRoute({
  model: Modules.me,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readLens',
  skipId: true,
  responseSchema: lensResponseSchema,
  description:
    'The filter lens for communication logs of the signed-in user: filterable fields, owner-scoped template and component sourceValues, and facet decoration.',
  tags: [OpenApiTags.me, OpenApiTags.communicationLog],
});
