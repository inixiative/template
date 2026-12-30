/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadLensRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadLens';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';

export const adminCommunicationLogReadLensController = makeController(
  adminCommunicationLogReadLensRoute,
  async (_c, respond) => respond.ok(await fetchCommunicationLogLens(null)),
);
