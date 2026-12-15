/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplateLens } from '#/modules/emailTemplate/services/fetchEmailTemplateLens';
import { spaceLensEmailTemplateRoute } from '#/modules/space/routes/spaceLensEmailTemplate';

export const spaceLensEmailTemplateController = makeController(
  spaceLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const space = contextResource<'space'>(c);
    return respond.ok(
      await fetchEmailTemplateLens(slug, {
        ownerModel: 'Space',
        organizationId: space.organizationId,
        spaceId: space.id,
        locale,
      }),
    );
  },
);
