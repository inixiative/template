/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateReadRoute } from '#/modules/emailTemplate/routes/emailTemplateRead';

export const emailTemplateReadController = makeController(
  emailTemplateReadRoute,
  async (c, respond) => respond.ok(contextResource<'emailTemplate'>(c)),
);
