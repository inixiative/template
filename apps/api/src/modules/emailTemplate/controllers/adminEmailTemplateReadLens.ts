/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */

import { fetchEmailTemplateLens } from '@template/email/registry';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateReadLensRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateReadLens';

export const adminEmailTemplateReadLensController = makeController(
  adminEmailTemplateReadLensRoute,
  async (c, respond) => {
    const query = c.req.valid('query');
    const data = await fetchEmailTemplateLens(query.slug, {
      ownerModel: query.ownerModel,
      organizationId: query.organizationId,
      spaceId: query.spaceId,
      userId: query.userId,
      locale: query.locale,
    });
    return respond.ok(data);
  },
);
