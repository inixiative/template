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
import { emailOwnerOfOrganization } from '#/modules/emailTemplate/services/emailOwnerOfOrganization';
import { emailTemplateLibraryRows } from '#/modules/emailTemplate/services/emailTemplateLibraryRows';
import { organizationReadManyEmailTemplatesRoute } from '#/modules/organization/routes/organizationReadManyEmailTemplates';

export const organizationReadManyEmailTemplatesController = makeController(
  organizationReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const db = c.get('db');
    const owner = emailOwnerOfOrganization(contextResource<'organization'>(c));
    const { data, pagination } = await paginate(c, db.emailTemplate, {
      where: ownerCascadeWhere('EmailTemplate', { ...owner, locale: 'en' }),
      orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
    });
    return respond.ok(emailTemplateLibraryRows(data, owner), { pagination });
  },
);
