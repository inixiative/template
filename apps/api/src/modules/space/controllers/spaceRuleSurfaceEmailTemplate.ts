/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfSpace } from '#/modules/emailTemplate/services/emailOwnerOfSpace';
import { emailTemplateRuleSurface } from '#/modules/emailTemplate/services/emailTemplateRuleSurface';
import { spaceRuleSurfaceEmailTemplateRoute } from '#/modules/space/routes/spaceRuleSurfaceEmailTemplate';

export const spaceRuleSurfaceEmailTemplateController = makeController(
  spaceRuleSurfaceEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale = 'en' } = c.req.valid('json');
    return respond.ok(
      await emailTemplateRuleSurface(slug, {
        ...emailOwnerOfSpace(contextResource<'space'>(c)),
        locale,
      }),
    );
  },
);
