/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { ownerCommunicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { communicationLogReadResponseSchema } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyCommunicationLogsRoute = readRoute({
  model: Modules.me,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  many: true,
  skipId: true,
  paginate: true,
  filterLens: ownerCommunicationLogListFilterLens,
  responseSchema: communicationLogReadResponseSchema,
  tags: [OpenApiTags.me, OpenApiTags.communicationLog],
});
