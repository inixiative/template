/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { filterSourcesResponseSchema } from '#/lib/jsonSchema/sourceValuesSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationUserReadFilterSourcesCommunicationLogRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readFilterSources',
  responseSchema: filterSourcesResponseSchema,
  description: 'Filter source options for organization member communication logs.',
});
