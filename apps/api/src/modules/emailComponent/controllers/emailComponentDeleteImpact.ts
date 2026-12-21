/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { fetchEmailComponentDeleteImpact } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailComponentDeleteImpactRoute } from '#/modules/emailComponent/routes/emailComponentDeleteImpact';

export const emailComponentDeleteImpactController = makeController(
  emailComponentDeleteImpactRoute,
  async (c, respond) => {
    const component = contextResource<'emailComponent'>(c);
    const data = await fetchEmailComponentDeleteImpact(component);
    return respond.ok(data);
  },
);
