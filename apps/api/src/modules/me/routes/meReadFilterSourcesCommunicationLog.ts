/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:email
 * @uses primitive:routeTemplates
 */
import { filterSourcesResponseSchema } from '#/lib/jsonSchema/sourceValuesSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const meReadFilterSourcesCommunicationLogRoute = readRoute({
  model: Modules.me,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readFilterSources',
  skipId: true,
  responseSchema: filterSourcesResponseSchema,
  description: 'Filter source options for personal communication logs.',
});
