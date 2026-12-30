/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { fetchLensFilterSources } from '#/lib/prisma/fetchLensFilterSources';
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadFilterSourcesRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadFilterSources';
import { communicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';

export const adminCommunicationLogReadFilterSourcesController = makeController(
  adminCommunicationLogReadFilterSourcesRoute,
  async (c, respond) => respond.ok(await fetchLensFilterSources(c, communicationLogListFilterLens)),
);
