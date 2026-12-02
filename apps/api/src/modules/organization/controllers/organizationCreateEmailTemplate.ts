/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createTenantEmailTemplate } from '#/modules/emailTemplate/services/createTenantEmailTemplate';
import { emailOwnerOfOrganization } from '#/modules/emailTemplate/services/emailOwnerOfOrganization';
import { organizationCreateEmailTemplateRoute } from '#/modules/organization/routes/organizationCreateEmailTemplate';

export const organizationCreateEmailTemplateController = makeController(
  organizationCreateEmailTemplateRoute,
  async (c, respond) => {
    return respond.created(
      await createTenantEmailTemplate(
        emailOwnerOfOrganization(contextResource<'organization'>(c)),
        c.req.valid('json'),
      ),
    );
  },
);
