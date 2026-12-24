/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { EMAIL_OWNER_FIELDS } from '@template/email/render/owner';
import { omit, pick } from 'es-toolkit';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailComponentCreateRoute } from '#/modules/emailComponent/routes/adminEmailComponentCreate';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';

export const adminEmailComponentCreateController = makeController(
  adminEmailComponentCreateRoute,
  async (c, respond) => {
    const body = c.req.valid('json');
    const owner = pick(body, EMAIL_OWNER_FIELDS);
    const input = omit(body, EMAIL_OWNER_FIELDS);
    const data = await saveEmailComponentAtOwner(owner, input, c.get('permix'), 'create');
    return respond.created(data);
  },
);
