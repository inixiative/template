/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { fetchEmailTemplateDeleteImpact } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateDeleteImpactRoute } from '#/modules/emailTemplate/routes/emailTemplateDeleteImpact';

export const emailTemplateDeleteImpactController = makeController(
  emailTemplateDeleteImpactRoute,
  async (c, respond) => {
    const template = contextResource<'emailTemplate'>(c);
    const data = await fetchEmailTemplateDeleteImpact(template);
    return respond.ok(data);
  },
);
