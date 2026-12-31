/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { integrationReadManyCredentialsRoute } from '#/modules/integration/routes/integrationReadManyCredentials';

export const integrationReadManyCredentialsController = makeController(
  integrationReadManyCredentialsRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const { data, pagination } = await paginate(c, db.credential, {
      where: { resourceIntegrationId: contextResource<'integration'>(c).id },
    });
    return respond.ok(data.map(redactCredential), { pagination });
  },
);
