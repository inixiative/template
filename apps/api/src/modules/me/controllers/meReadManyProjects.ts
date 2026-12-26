/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses feature:project
 */
import { db } from '@template/db';
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { meReadManyProjectsRoute } from '#/modules/me/routes/meReadManyProjects';

export const meReadManyProjectsController = makeController(
  meReadManyProjectsRoute,
  async (c, respond) => {
    const where = await fetchSubmodelAdmittedRecordsWhere(c);
    const { data, pagination } = await paginate(c, db.project, { where });
    return respond.ok(data, { pagination });
  },
);
