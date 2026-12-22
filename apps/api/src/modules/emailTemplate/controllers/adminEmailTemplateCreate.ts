/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { omit, pick } from 'lodash-es';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateCreateRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateCreate';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';

const OWNER_FIELDS = ['ownerModel', 'organizationId', 'spaceId', 'userId'] as const;

export const adminEmailTemplateCreateController = makeController(
  adminEmailTemplateCreateRoute,
  async (c, respond) => {
    const body = c.req.valid('json');
    const owner = pick(body, OWNER_FIELDS);
    const input = omit(body, OWNER_FIELDS);
    const data = await saveEmailTemplateAtOwner(owner, input, c.get('permix'), 'create');
    return respond.created(data);
  },
);
