/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateRuleSurface } from '#/modules/emailTemplate/services/emailTemplateRuleSurface';
import { spaceRuleSurfaceEmailTemplateRoute } from '#/modules/space/routes/spaceRuleSurfaceEmailTemplate';

export const spaceRuleSurfaceEmailTemplateController = makeController(
  spaceRuleSurfaceEmailTemplateRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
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
