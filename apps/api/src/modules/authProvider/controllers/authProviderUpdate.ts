/**
 * @atlas
 * @kind controller
 * @partOf feature:auth
 * @uses none
 */
import { db } from '@template/db';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';
import { isEmptyObject } from 'es-toolkit';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { authProviderUpdateRoute } from '#/modules/authProvider/routes/authProviderUpdate';

export const authProviderUpdateController = makeController(
  authProviderUpdateRoute,
  async (c, respond) => {
    const authProvider = contextResource<'authProvider'>(c);
    const { secrets, ...body } = c.req.valid('json');

    let encryptedData = {};

    if (secrets && !isEmptyObject(secrets)) {
      encryptedData = await encryptField('authProvider', 'secrets', {
        ...authProvider,
        ...body,
        secrets,
      });
    }

    const updated = await db.authProvider.update({
      where: { id: authProvider.id },
      data: {
        ...body,
        ...encryptedData,
      },
    });

    const {
      encryptedSecrets,
      encryptedSecretsMetadata,
      encryptedSecretsKeyVersion,
      ...safeProvider
    } = updated;

    return respond.ok(safeProvider);
  },
);
