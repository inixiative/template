/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { fetchLensSourceValues } from '#/lib/prisma/fetchLensSourceValues';
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadSourceValuesRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadSourceValues';
import { communicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';

export const adminCommunicationLogReadSourceValuesController = makeController(
  adminCommunicationLogReadSourceValuesRoute,
  async (c, respond) => respond.ok(await fetchLensSourceValues(c, communicationLogListFilterLens)),
);
