/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, superadmin
 * @uses primitive:routeTemplates
 */
import { deletedAtWhereFromQuery } from '#/lib/prisma/deletedAtWhereFromQuery';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminOrganizationReadManyRoute } from '#/modules/organization/routes/adminOrganizationReadMany';

export const adminOrganizationReadManyController = makeController(
  adminOrganizationReadManyRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { deleted } = c.req.valid('query');

    const { data, pagination } = await paginate(c, db.organization, {
      where: {
        deletedAt: deletedAtWhereFromQuery(deleted),
      },
    });

    return respond.ok(data, { pagination });
  },
);
