/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { hydrateEmailRows } from '@template/email/render';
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
    const hydrated = await hydrateEmailRows(data);
    return respond.ok(hydrated, { pagination });
  },
);
