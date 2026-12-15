/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplateLens } from '#/modules/emailTemplate/services/fetchEmailTemplateLens';
import { meLensEmailTemplateRoute } from '#/modules/me/routes/meLensEmailTemplate';

export const meLensEmailTemplateController = makeController(
  meLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const data = await fetchEmailTemplateLens(slug, {
      ownerModel: 'User',
      userId: actingUser(c)!.id,
      locale,
    });
    return respond.ok(data);
  },
);
