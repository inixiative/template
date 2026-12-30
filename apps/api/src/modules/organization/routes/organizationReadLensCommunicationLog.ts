/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { lensResponseSchema } from '#/lib/jsonSchema/lensResponseSchema';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const organizationReadLensCommunicationLogRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readLens',
  responseSchema: lensResponseSchema,
  description:
    'The filter lens for communication logs of this organization: filterable fields, owner-scoped template and component sourceValues, and facet decoration.',
});
