/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';
import { organizationUserCreateEmailComponentRoute } from '#/modules/organizationUser/routes/organizationUserCreateEmailComponent';

export const organizationUserCreateEmailComponentController = makeController(
  organizationUserCreateEmailComponentRoute,
  async (c, respond) => {
    const data = await saveEmailComponentAtOwner(
      contextEmailOwner(c),
      c.req.valid('json'),
      c.get('permix'),
      'create',
    );
    return respond.created(data);
  },
);
