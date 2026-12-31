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
import { integrationFamilyReadManyCredentialsRoute } from '#/modules/integrationFamily/routes/integrationFamilyReadManyCredentials';

export const integrationFamilyReadManyCredentialsController = makeController(
  integrationFamilyReadManyCredentialsRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const { data, pagination } = await paginate(c, db.credential, {
      where: { resourceIntegrationFamilyId: contextResource<'integrationFamily'>(c).id },
    });
    return respond.ok(data.map(redactCredential), { pagination });
  },
);
