/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { credentialSecretOmit } from '#/modules/credential/schemas/credentialSchemas';
import { integrationFamilyReadManyCredentialsRoute } from '#/modules/integrationFamily/routes/integrationFamilyReadManyCredentials';

export const integrationFamilyReadManyCredentialsController = makeController(
  integrationFamilyReadManyCredentialsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.credential, {
      where: submodelOwnerWhere(c),
      omit: credentialSecretOmit,
    });
    return respond.ok(data, { pagination });
  },
);
