/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { communicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { communicationLogReadResponseSchema } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';
import { Modules } from '#/modules/modules';

export const adminCommunicationLogReadManyRoute = readRoute({
  model: Modules.communicationLog,
  many: true,
  paginate: true,
  admin: true,
  filterLens: communicationLogListFilterLens,
  responseSchema: communicationLogReadResponseSchema,
});
