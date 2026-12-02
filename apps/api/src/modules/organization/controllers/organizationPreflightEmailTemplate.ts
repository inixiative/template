/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfOrganization } from '#/modules/emailTemplate/services/emailOwnerOfOrganization';
import { emailTemplatePreflight } from '#/modules/emailTemplate/services/emailTemplatePreflight';
import { organizationPreflightEmailTemplateRoute } from '#/modules/organization/routes/organizationPreflightEmailTemplate';

export const organizationPreflightEmailTemplateController = makeController(
  organizationPreflightEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreflight({
        ...c.req.valid('json'),
        ...emailOwnerOfOrganization(contextResource<'organization'>(c)),
      }),
    );
  },
);
