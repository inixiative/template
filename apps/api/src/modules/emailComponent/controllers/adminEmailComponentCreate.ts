/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { omit, pick } from 'lodash-es';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailComponentCreateRoute } from '#/modules/emailComponent/routes/adminEmailComponentCreate';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';

const OWNER_FIELDS = ['ownerModel', 'organizationId', 'spaceId', 'userId'] as const;

export const adminEmailComponentCreateController = makeController(
  adminEmailComponentCreateRoute,
  async (c, respond) => {
    const body = c.req.valid('json');
    const owner = pick(body, OWNER_FIELDS);
    const input = omit(body, OWNER_FIELDS);
    const data = await saveEmailComponentAtOwner(owner, input, c.get('permix'), 'create');
    return respond.created(data);
  },
);
