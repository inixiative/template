/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateRuleSurface } from '#/modules/emailTemplate/services/emailTemplateRuleSurface';
import { organizationRuleSurfaceEmailTemplateRoute } from '#/modules/organization/routes/organizationRuleSurfaceEmailTemplate';

export const organizationRuleSurfaceEmailTemplateController = makeController(
  organizationRuleSurfaceEmailTemplateRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    const { slug, locale = 'en' } = c.req.valid('json');
    return respond.ok(
      await emailTemplateRuleSurface(slug, {
        ...owner,
        locale,
      }),
    );
  },
);
