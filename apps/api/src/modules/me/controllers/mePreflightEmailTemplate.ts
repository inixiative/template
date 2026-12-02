/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfUser } from '#/modules/emailTemplate/services/emailOwnerOfUser';
import { emailTemplatePreflight } from '#/modules/emailTemplate/services/emailTemplatePreflight';
import { mePreflightEmailTemplateRoute } from '#/modules/me/routes/mePreflightEmailTemplate';

export const mePreflightEmailTemplateController = makeController(
  mePreflightEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreflight({ ...c.req.valid('json'), ...emailOwnerOfUser(actingUser(c)!) }),
    );
  },
);
