/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { ApiError } from '@inixiative/api-client';
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { claimRefreshToken } from '#/modules/credential/services/claimRefreshToken';
import { createCredential } from '#/modules/credential/services/createCredential';
import { integrationCreateCredentialRoute } from '#/modules/integration/routes/integrationCreateCredential';

export const integrationCreateCredentialController = makeController(
  integrationCreateCredentialRoute,
  async (c, respond) => {
    const integration = contextResource<'integration'>(c);
    c.header('Cache-Control', 'no-store');
    const { secret, expiresAt, ...body } = c.req.valid('json');
    if (expiresAt && new Date(expiresAt) <= new Date()) {
      throw makeError({ status: 400, message: 'Credential already expired' });
    }
    const definition = integration.provider ? findProvider(integration.provider) : undefined;
    if (definition) {
      if (!acceptedCredentialMethods(definition.key).includes(body.method)) {
        throw makeError({ status: 400, message: 'Unsupported credential method' });
      }
      try {
        validateCredentialSecret(body.method, secret, definition.key);
      } catch (error) {
        if (error instanceof ApiError) throw makeError({ status: 400, message: error.message });
        throw error;
      }
    }

    const credential = await db.txn(async () => {
      await db.findForUpdate('Integration', { id: integration.id });
      const created = await createCredential({
        ...body,
        resource: { resourceModel: 'Integration', resourceId: integration.id },
        secret,
        expiresAt,
      });
      if (secret.oauth && definition) {
        try {
          await claimRefreshToken(
            created.id,
            { provider: definition.key },
            secret.oauth.refreshToken,
          );
        } catch (error) {
          if (error instanceof ApiError) throw makeError({ status: 409, message: error.code });
          throw error;
        }
      }
      return created;
    });
    return respond.created(redactCredential(credential));
  },
);
