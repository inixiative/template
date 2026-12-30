/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
import { spaceUserCreateEmailTemplateRoute } from '#/modules/spaceUser/routes/spaceUserCreateEmailTemplate';

export const spaceUserCreateEmailTemplateController = makeController(
  spaceUserCreateEmailTemplateRoute,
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
