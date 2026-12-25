/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { organizationPreviewEmailTemplateRoute } from '#/modules/organization/routes/organizationPreviewEmailTemplate';

export const organizationPreviewEmailTemplateController = makeController(
  organizationPreviewEmailTemplateRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    const data = await emailTemplatePreview({
      ...c.req.valid('json'),
      ...owner,
    });
    return respond.ok(data);
  },
);
