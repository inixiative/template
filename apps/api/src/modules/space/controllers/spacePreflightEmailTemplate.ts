/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfSpace } from '#/modules/emailTemplate/services/emailOwnerOfSpace';
import { emailTemplatePreflight } from '#/modules/emailTemplate/services/emailTemplatePreflight';
import { spacePreflightEmailTemplateRoute } from '#/modules/space/routes/spacePreflightEmailTemplate';

export const spacePreflightEmailTemplateController = makeController(
  spacePreflightEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreflight({
        ...c.req.valid('json'),
        ...emailOwnerOfSpace(contextResource<'space'>(c)),
      }),
    );
  },
);
