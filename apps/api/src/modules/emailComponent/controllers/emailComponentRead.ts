/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { hydrateEmailRow } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailComponentReadRoute } from '#/modules/emailComponent/routes/emailComponentRead';

export const emailComponentReadController = makeController(
  emailComponentReadRoute,
  async (c, respond) => {
    const data = await hydrateEmailRow(contextResource<'emailComponent'>(c));
    return respond.ok(data);
  },
);
