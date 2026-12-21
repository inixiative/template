/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminEmailComponentReadManyRoute } from '#/modules/emailComponent/routes/adminEmailComponentReadMany';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';

export const adminEmailComponentReadManyController = makeController(
  adminEmailComponentReadManyRoute,
  async (c, respond) => {
    const owner = { ownerModel: c.req.valid('query').ownerModel };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner, { cascade: false });
    return respond.ok(data, { pagination });
  },
);
