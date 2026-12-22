/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { hydrateEmailRow } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateReadRoute } from '#/modules/emailTemplate/routes/emailTemplateRead';

export const emailTemplateReadController = makeController(
  emailTemplateReadRoute,
  async (c, respond) => {
    const data = await hydrateEmailRow(contextResource<'emailTemplate'>(c));
    return respond.ok(data);
  },
);
