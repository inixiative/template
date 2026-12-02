/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreflight } from '#/modules/emailTemplate/services/emailTemplatePreflight';
import { mePreflightEmailTemplateRoute } from '#/modules/me/routes/mePreflightEmailTemplate';

export const mePreflightEmailTemplateController = makeController(
  mePreflightEmailTemplateRoute,
  async (c, respond) => {
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    return respond.ok(await emailTemplatePreflight({ ...c.req.valid('json'), ...owner }));
  },
);
