/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { fetchEmailTemplateLens } from '@template/email/registry';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationUserReadLensEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserReadLensEmailTemplate';

export const organizationUserReadLensEmailTemplateController = makeController(
  organizationUserReadLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const organizationUser = contextResource<'organizationUser'>(c);
    const data = await fetchEmailTemplateLens(slug, {
      ownerModel: 'OrganizationUser',
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
      locale,
    });
    return respond.ok(data);
  },
);
