/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { createEmailTemplateAtOwner } from '#/modules/emailTemplate/services/createEmailTemplateAtOwner';
import { meCreateEmailTemplateRoute } from '#/modules/me/routes/meCreateEmailTemplate';

export const meCreateEmailTemplateController = makeController(
  meCreateEmailTemplateRoute,
  async (c, respond) => {
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    return respond.created(
      await createEmailTemplateAtOwner(owner, c.req.valid('json'), c.get('permix')),
    );
  },
);
