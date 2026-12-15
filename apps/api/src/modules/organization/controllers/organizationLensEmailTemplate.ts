/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplateLens } from '#/modules/emailTemplate/services/fetchEmailTemplateLens';
import { organizationLensEmailTemplateRoute } from '#/modules/organization/routes/organizationLensEmailTemplate';

export const organizationLensEmailTemplateController = makeController(
  organizationLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    return respond.ok(
      await fetchEmailTemplateLens(slug, {
        ownerModel: 'Organization',
        organizationId: contextResource<'organization'>(c).id,
        locale,
      }),
    );
  },
);
