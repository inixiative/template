/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations
 * @uses primitive:routeTemplates
 */
import { providersInIntegrationFamily } from '@inixiative/integrations/catalog/providersInIntegrationFamily';
import { Provider } from '@template/db/generated/client/enums';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyReadRoute } from '#/modules/integrationFamily/routes/integrationFamilyRead';

const offeredProviders = new Set<string>(Object.values(Provider));

const isOfferedProvider = (key: string): key is Provider => offeredProviders.has(key);

export const integrationFamilyReadController = makeController(
  integrationFamilyReadRoute,
  async (c, respond) => {
    const integrationFamily = contextResource<'integrationFamily'>(c);
    const providers = providersInIntegrationFamily(integrationFamily.key)
      .map(({ key }) => key)
      .filter(isOfferedProvider);
    return respond.ok({ ...integrationFamily, providers });
  },
);
