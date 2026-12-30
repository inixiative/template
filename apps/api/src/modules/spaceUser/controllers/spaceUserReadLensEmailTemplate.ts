/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { fetchEmailTemplateLens } from '@template/email/registry';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceUserReadLensEmailTemplateRoute } from '#/modules/spaceUser/routes/spaceUserReadLensEmailTemplate';

export const spaceUserReadLensEmailTemplateController = makeController(
  spaceUserReadLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const spaceUser = contextResource<'spaceUser'>(c);
    const data = await fetchEmailTemplateLens(slug, {
      ownerModel: 'SpaceUser',
      organizationId: spaceUser.organizationId,
      spaceId: spaceUser.spaceId,
      userId: spaceUser.userId,
      locale,
    });
    return respond.ok(data);
  },
);
