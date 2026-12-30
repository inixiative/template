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
import { ownerEmailComponentsQuery } from '#/modules/emailComponent/queries/ownerEmailComponentsQuery';
import { organizationReadManyEmailComponentsRoute } from '#/modules/organization/routes/organizationReadManyEmailComponents';

export const organizationReadManyEmailComponentsController = makeController(
  organizationReadManyEmailComponentsRoute,
  async (c, respond) => {
    const { owner, where, defaultOrderBy } = await ownerEmailComponentsQuery(c);
    const { data, pagination } = await paginate(c, db.emailComponent, { where, defaultOrderBy });
    return respond.ok(await hydrateEmailRows(data, owner), { pagination });
  },
);
