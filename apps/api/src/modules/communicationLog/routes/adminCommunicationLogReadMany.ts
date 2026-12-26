/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { adminCommunicationLogResponseSchema } from '#/modules/communicationLog/schemas/adminCommunicationLogResponseSchema';
import { Modules } from '#/modules/modules';

export const adminCommunicationLogReadManyRoute = readRoute({
  model: Modules.communicationLog,
  many: true,
  paginate: true,
  admin: true,
  filterLens: { parent: lensFor('CommunicationLog') },
  responseSchema: adminCommunicationLogResponseSchema,
});
