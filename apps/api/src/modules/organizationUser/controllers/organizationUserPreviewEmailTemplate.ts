/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { organizationUserPreviewEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserPreviewEmailTemplate';

export const organizationUserPreviewEmailTemplateController = makeController(
  organizationUserPreviewEmailTemplateRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    const owner = {
      ownerModel: 'OrganizationUser' as const,
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
    };
    const data = await emailTemplatePreview({
      ...c.req.valid('json'),
      ...owner,
    });
    return respond.ok(data);
  },
);
