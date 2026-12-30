/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';
import { spaceUserCreateEmailComponentRoute } from '#/modules/spaceUser/routes/spaceUserCreateEmailComponent';

export const spaceUserCreateEmailComponentController = makeController(
  spaceUserCreateEmailComponentRoute,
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
