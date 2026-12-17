/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateReadManyRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateReadMany';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';

export const adminEmailTemplateReadManyController = makeController(
  adminEmailTemplateReadManyRoute,
  async (c, respond) => {
    const owner = { ownerModel: c.req.valid('query').ownerModel };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner, { cascade: false });
    return respond.ok(data, { pagination });
  },
);
