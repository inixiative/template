/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreflight } from '#/modules/emailTemplate/services/emailTemplatePreflight';
import { spacePreflightEmailTemplateRoute } from '#/modules/space/routes/spacePreflightEmailTemplate';

export const spacePreflightEmailTemplateController = makeController(
  spacePreflightEmailTemplateRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    return respond.ok(
      await emailTemplatePreflight({
        ...c.req.valid('json'),
        ...owner,
      }),
    );
  },
);
