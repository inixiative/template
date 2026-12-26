/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { fetchEmailTemplateLens } from '@template/email/registry';
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meReadLensEmailTemplateRoute } from '#/modules/me/routes/meReadLensEmailTemplate';

export const meReadLensEmailTemplateController = makeController(
  meReadLensEmailTemplateRoute,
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
