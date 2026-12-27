/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateDeleteRoute } from '#/modules/emailTemplate/routes/emailTemplateDelete';

export const emailTemplateDeleteController = makeController(
  emailTemplateDeleteRoute,
  async (c, respond) => {
    const template = contextResource<'emailTemplate'>(c);
    await db.emailTemplate.update({
      where: { id: template.id },
      data: { deletedAt: new Date() },
    });
    return respond.noContent();
  },
);
