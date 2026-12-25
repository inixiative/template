/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplatePreviewRoute } from '#/modules/emailTemplate/routes/adminEmailTemplatePreview';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';

export const adminEmailTemplatePreviewController = makeController(
  adminEmailTemplatePreviewRoute,
  async (c, respond) => {
    const data = await emailTemplatePreview(c.req.valid('json'));
    return respond.ok(data);
  },
);
