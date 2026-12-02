/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfOrganization } from '#/modules/emailTemplate/services/emailOwnerOfOrganization';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { organizationPreviewEmailTemplateRoute } from '#/modules/organization/routes/organizationPreviewEmailTemplate';

export const organizationPreviewEmailTemplateController = makeController(
  organizationPreviewEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreview({
        ...c.req.valid('json'),
        ...emailOwnerOfOrganization(contextResource<'organization'>(c)),
      }),
    );
  },
);
