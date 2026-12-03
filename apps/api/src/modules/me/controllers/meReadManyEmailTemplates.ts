/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { ownerCascadeWhere } from '@template/email/render';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateLibraryRows } from '#/modules/emailTemplate/services/emailTemplateLibraryRows';
import { meReadManyEmailTemplatesRoute } from '#/modules/me/routes/meReadManyEmailTemplates';

export const meReadManyEmailTemplatesController = makeController(
  meReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const db = c.get('db');
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    const { data, pagination } = await paginate(c, db.emailTemplate, {
      where: ownerCascadeWhere('EmailTemplate', owner),
      orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    return respond.ok(emailTemplateLibraryRows(data, owner), { pagination });
  },
);
