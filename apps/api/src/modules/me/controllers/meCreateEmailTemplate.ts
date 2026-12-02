/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { createTenantEmailTemplate } from '#/modules/emailTemplate/services/createTenantEmailTemplate';
import { emailOwnerOfUser } from '#/modules/emailTemplate/services/emailOwnerOfUser';
import { meCreateEmailTemplateRoute } from '#/modules/me/routes/meCreateEmailTemplate';

export const meCreateEmailTemplateController = makeController(
  meCreateEmailTemplateRoute,
  async (c, respond) => {
    return respond.created(
      await createTenantEmailTemplate(emailOwnerOfUser(actingUser(c)!), c.req.valid('json')),
    );
  },
);
