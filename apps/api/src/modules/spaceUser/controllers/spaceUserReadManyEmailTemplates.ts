/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { hydrateEmailRows } from '@template/email/render';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerEmailTemplatesQuery } from '#/modules/emailTemplate/queries/ownerEmailTemplatesQuery';
import { spaceUserReadManyEmailTemplatesRoute } from '#/modules/spaceUser/routes/spaceUserReadManyEmailTemplates';

export const spaceUserReadManyEmailTemplatesController = makeController(
  spaceUserReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const { owner, where, defaultOrderBy } = await ownerEmailTemplatesQuery(c);
    const { data, pagination } = await paginate(c, db.emailTemplate, { where, defaultOrderBy });
    return respond.ok(await hydrateEmailRows(data, owner), { pagination });
  },
);
