/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { EMAIL_OWNER_FIELDS } from '@template/email/render/owner';
import { omit, pick } from 'es-toolkit';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateCreateRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateCreate';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';

export const adminEmailTemplateCreateController = makeController(
  adminEmailTemplateCreateRoute,
  async (c, respond) => {
    const body = c.req.valid('json');
    const owner = pick(body, EMAIL_OWNER_FIELDS);
    const input = omit(body, EMAIL_OWNER_FIELDS);
    const data = await saveEmailTemplateAtOwner(owner, input, c.get('permix'), 'create');
    return respond.created(data);
  },
);
