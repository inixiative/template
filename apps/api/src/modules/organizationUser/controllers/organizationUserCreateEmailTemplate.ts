/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
import { organizationUserCreateEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserCreateEmailTemplate';

export const organizationUserCreateEmailTemplateController = makeController(
  organizationUserCreateEmailTemplateRoute,
  async (c, respond) => {
    const data = await saveEmailTemplateAtOwner(
      contextEmailOwner(c),
      c.req.valid('json'),
      c.get('permix'),
      'create',
    );
    return respond.created(data);
  },
);
