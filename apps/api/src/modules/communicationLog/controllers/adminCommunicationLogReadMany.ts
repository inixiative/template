/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadManyRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadMany';
import { ADMIN_COMMUNICATION_LOG_SELECT } from '#/modules/communicationLog/schemas/adminCommunicationLogResponseSchema';

export const adminCommunicationLogReadManyController = makeController(
  adminCommunicationLogReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.communicationLog, {
      select: ADMIN_COMMUNICATION_LOG_SELECT,
    });
    return respond.ok(data, { pagination });
  },
);
