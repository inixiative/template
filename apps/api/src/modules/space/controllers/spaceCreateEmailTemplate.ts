/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createTenantEmailTemplate } from '#/modules/emailTemplate/services/createTenantEmailTemplate';
import { emailOwnerOfSpace } from '#/modules/emailTemplate/services/emailOwnerOfSpace';
import { spaceCreateEmailTemplateRoute } from '#/modules/space/routes/spaceCreateEmailTemplate';

export const spaceCreateEmailTemplateController = makeController(
  spaceCreateEmailTemplateRoute,
  async (c, respond) => {
    return respond.created(
      await createTenantEmailTemplate(
        emailOwnerOfSpace(contextResource<'space'>(c)),
        c.req.valid('json'),
      ),
    );
  },
);
