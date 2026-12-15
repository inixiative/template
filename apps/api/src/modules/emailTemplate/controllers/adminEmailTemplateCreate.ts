/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import type { EmailOwnerRef } from '@template/email/render/owner';
import { omit } from 'lodash-es';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateCreateRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateCreate';
import { createEmailTemplateAtOwner } from '#/modules/emailTemplate/services/createEmailTemplateAtOwner';

export const adminEmailTemplateCreateController = makeController(
  adminEmailTemplateCreateRoute,
  async (c, respond) => {
    const body = c.req.valid('json');
    const owner: EmailOwnerRef = {
      ownerModel: body.ownerModel,
      organizationId: body.organizationId ?? undefined,
      spaceId: body.spaceId ?? undefined,
      userId: body.userId ?? undefined,
    };
    const input = omit(body, ['ownerModel', 'organizationId', 'spaceId', 'userId']);
    return respond.created(await createEmailTemplateAtOwner(owner, input, c.get('permix')));
  },
);
