/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */

import { providersInIntegrationFamily } from '@inixiative/integrations/catalog/providersInIntegrationFamily';
import type { IntegrationFamily } from '@inixiative/integrations/contracts';
import { Provider } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyReadRoute } from '#/modules/integrationFamily/routes/integrationFamilyRead';

const offeredProviders = new Set<string>(Object.values(Provider));

export const integrationFamilyReadController = makeController(
  integrationFamilyReadRoute,
  async (c, respond) => {
    const integrationFamily = contextResource<'integrationFamily'>(c);
    const integrations = await c.get('db').integration.findMany({
      where: { integrationFamilyId: integrationFamily.id },
      orderBy: { createdAt: 'asc' },
    });
    const providers = providersInIntegrationFamily(
      integrationFamily.integrationFamily as IntegrationFamily,
    ).flatMap(({ key }) => (offeredProviders.has(key) ? [key as Provider] : []));
    return respond.ok({ ...integrationFamily, integrations, providers });
  },
);
