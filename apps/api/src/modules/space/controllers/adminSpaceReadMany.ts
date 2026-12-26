/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { deletedAtWhereFromQuery } from '#/lib/prisma/deletedAtWhereFromQuery';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminSpaceReadManyRoute } from '#/modules/space/routes/adminSpaceReadMany';

export const adminSpaceReadManyController = makeController(
  adminSpaceReadManyRoute,
  async (c, respond) => {
    const { deleted, organizationId } = c.req.valid('query');

    const { data, pagination } = await paginate(c, db.space, {
      where: {
        deletedAt: deletedAtWhereFromQuery(deleted),
        organizationId: organizationId || undefined,
      },
    });

    return respond.ok(data, { pagination });
  },
);
