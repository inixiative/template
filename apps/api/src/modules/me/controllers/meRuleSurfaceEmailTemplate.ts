/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfUser } from '#/modules/emailTemplate/services/emailOwnerOfUser';
import { emailTemplateRuleSurface } from '#/modules/emailTemplate/services/emailTemplateRuleSurface';
import { meRuleSurfaceEmailTemplateRoute } from '#/modules/me/routes/meRuleSurfaceEmailTemplate';

export const meRuleSurfaceEmailTemplateController = makeController(
  meRuleSurfaceEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale = 'en' } = c.req.valid('json');
    return respond.ok(
      await emailTemplateRuleSurface(slug, { ...emailOwnerOfUser(actingUser(c)!), locale }),
    );
  },
);
