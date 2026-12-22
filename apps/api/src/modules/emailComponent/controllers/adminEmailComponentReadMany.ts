/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { hydrateEmailRows } from '#/lib/email/hydrateEmailRows';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailComponentReadManyRoute } from '#/modules/emailComponent/routes/adminEmailComponentReadMany';

export const adminEmailComponentReadManyController = makeController(
  adminEmailComponentReadManyRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate(c, db.emailComponent, {
      orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    return respond.ok(await hydrateEmailRows(data), { pagination });
  },
);
