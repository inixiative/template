/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateCreateRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateCreate';
import { createEmailTemplateAtOwner } from '#/modules/emailTemplate/services/createEmailTemplateAtOwner';

export const adminEmailTemplateCreateController = makeController(
  adminEmailTemplateCreateRoute,
  async (c, respond) => {
    const { ownerModel, ...input } = c.req.valid('json');
    return respond.created(await createEmailTemplateAtOwner({ ownerModel }, input));
  },
);
