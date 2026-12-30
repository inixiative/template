/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminCommunicationLogReadManyRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadMany';
import { COMMUNICATION_LOG_READ_SELECT } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';

export const adminCommunicationLogReadManyController = makeController(
  adminCommunicationLogReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.communicationLog, {
      select: COMMUNICATION_LOG_READ_SELECT,
      defaultOrderBy: [{ createdAt: 'desc' }],
    });
    return respond.ok(data, { pagination });
  },
);
