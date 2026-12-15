/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateLensRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateLens';
import { fetchEmailTemplateLens } from '#/modules/emailTemplate/services/fetchEmailTemplateLens';

export const adminEmailTemplateLensController = makeController(
  adminEmailTemplateLensRoute,
  async (c, respond) => {
    const query = c.req.valid('query');
    return respond.ok(
      await fetchEmailTemplateLens(query.slug, {
        ownerModel: query.ownerModel,
        organizationId: query.organizationId,
        spaceId: query.spaceId,
        userId: query.userId,
        locale: query.locale,
      }),
    );
  },
);
