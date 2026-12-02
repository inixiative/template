/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { ownerTierWhere } from '@template/email/render/owner';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateReadManyRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateReadMany';
import { emailTemplateLibraryRows } from '#/modules/emailTemplate/services/emailTemplateLibraryRows';

export const adminEmailTemplateReadManyController = makeController(
  adminEmailTemplateReadManyRoute,
  async (c, respond) => {
    const db = c.get('db');
    const owner = { ownerModel: c.req.valid('query').ownerModel };
    const { data, pagination } = await paginate(c, db.emailTemplate, {
      where: ownerTierWhere('EmailTemplate', owner),
      orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    return respond.ok(emailTemplateLibraryRows(data, owner), { pagination });
  },
);
