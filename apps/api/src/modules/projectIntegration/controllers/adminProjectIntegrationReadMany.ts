/**
 * @atlas
 * @kind controller
 * @partOf feature:project, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminProjectIntegrationReadManyRoute } from '#/modules/projectIntegration/routes/adminProjectIntegrationReadMany';

export const adminProjectIntegrationReadManyController = makeController(
  adminProjectIntegrationReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.projectIntegration);
    return respond.ok(data, { pagination });
  },
);
