/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { organizationUserPreviewEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserPreviewEmailTemplate';

export const organizationUserPreviewEmailTemplateController = makeController(
  organizationUserPreviewEmailTemplateRoute,
  async (c, respond) => {
    const data = await emailTemplatePreview({
      ...c.req.valid('json'),
      ...contextEmailOwner(c),
    });
    return respond.ok(data);
  },
);
