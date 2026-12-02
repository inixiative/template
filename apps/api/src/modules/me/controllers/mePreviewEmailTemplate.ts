/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfUser } from '#/modules/emailTemplate/services/emailOwnerOfUser';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { mePreviewEmailTemplateRoute } from '#/modules/me/routes/mePreviewEmailTemplate';

export const mePreviewEmailTemplateController = makeController(
  mePreviewEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreview({ ...c.req.valid('json'), ...emailOwnerOfUser(actingUser(c)!) }),
    );
  },
);
