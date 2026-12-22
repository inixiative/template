/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { makeController } from '#/lib/utils/makeController';
import { integrationDeleteImpactRoute } from '#/modules/integration/routes/integrationDeleteImpact';

export const integrationDeleteImpactController = makeController(
  integrationDeleteImpactRoute,
  async (c, respond) => {
    const integration = contextResource<'integration'>(c);
    return respond.ok(await fetchDeleteImpact('Integration', integration));
  },
);
