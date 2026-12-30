/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { fetchRouteLensSources } from '#/lib/prisma/fetchRouteLensSources';
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadLensSourcesRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadLensSources';

export const adminCommunicationLogReadLensSourcesController = makeController(
  adminCommunicationLogReadLensSourcesRoute,
  async (c, respond) => respond.ok(await fetchRouteLensSources(c)),
);
