/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { filterSourcesResponseSchema } from '#/lib/jsonSchema/sourceValuesSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const adminCommunicationLogReadFilterSourcesRoute = readRoute({
  model: Modules.communicationLog,
  action: 'readFilterSources',
  skipId: true,
  admin: true,
  responseSchema: filterSourcesResponseSchema,
  description: 'Filter source options for admin communication logs.',
});
