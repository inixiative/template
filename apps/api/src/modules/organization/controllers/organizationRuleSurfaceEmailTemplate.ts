/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfOrganization } from '#/modules/emailTemplate/services/emailOwnerOfOrganization';
import { emailTemplateRuleSurface } from '#/modules/emailTemplate/services/emailTemplateRuleSurface';
import { organizationRuleSurfaceEmailTemplateRoute } from '#/modules/organization/routes/organizationRuleSurfaceEmailTemplate';

export const organizationRuleSurfaceEmailTemplateController = makeController(
  organizationRuleSurfaceEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale = 'en' } = c.req.valid('json');
    return respond.ok(
      await emailTemplateRuleSurface(slug, {
        ...emailOwnerOfOrganization(contextResource<'organization'>(c)),
        locale,
      }),
    );
  },
);
