/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { ownerCascadeWhere } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateLibraryRows } from '#/modules/emailTemplate/services/emailTemplateLibraryRows';
import { spaceReadManyEmailTemplatesRoute } from '#/modules/space/routes/spaceReadManyEmailTemplates';

export const spaceReadManyEmailTemplatesController = makeController(
  spaceReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const db = c.get('db');
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    const { data, pagination } = await paginate(c, db.emailTemplate, {
      where: ownerCascadeWhere('EmailTemplate', owner),
      orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    return respond.ok(emailTemplateLibraryRows(data, owner), { pagination });
  },
);
