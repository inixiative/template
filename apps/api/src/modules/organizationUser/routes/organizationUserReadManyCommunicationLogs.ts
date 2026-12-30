/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { ownerCommunicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { communicationLogReadResponseSchema } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';
import { Modules } from '#/modules/modules';

export const organizationUserReadManyCommunicationLogsRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  many: true,
  paginate: true,
  filterLens: ownerCommunicationLogListFilterLens,
  responseSchema: communicationLogReadResponseSchema,
});
