/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { mePreviewEmailTemplateRoute } from '#/modules/me/routes/mePreviewEmailTemplate';

export const mePreviewEmailTemplateController = makeController(
  mePreviewEmailTemplateRoute,
  async (c, respond) => {
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    const data = await emailTemplatePreview({ ...c.req.valid('json'), ...owner });
    return respond.ok(data);
  },
);
