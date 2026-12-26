/**
 * @atlas
 * @kind controller
 * @partOf feature:project, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminProjectReadManyRoute } from '#/modules/project/routes/adminProjectReadMany';

export const adminProjectReadManyController = makeController(
  adminProjectReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.project);
    return respond.ok(data, { pagination });
  },
);
