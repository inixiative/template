/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { hydrateEmailRows } from '@template/email/render';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateReadManyRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateReadMany';

export const adminEmailTemplateReadManyController = makeController(
  adminEmailTemplateReadManyRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.emailTemplate, {
      defaultOrderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    const hydrated = await hydrateEmailRows(data);
    return respond.ok(hydrated, { pagination });
  },
);
