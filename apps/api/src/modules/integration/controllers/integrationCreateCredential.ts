/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { createCredential } from '#/modules/credential/services/createCredential';
import {
  claimSubmittedRefreshToken,
  validateSubmittedCredentialSecret,
} from '#/modules/credential/services/validateCredentialSubmission';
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
    const owner = definition ? ({ provider: definition.key } as const) : null;
    validateSubmittedCredentialSecret(owner, body.method, secret);

    const credential = await db.txn(async () => {
      const [parent] = await db.findForUpdate('Integration', { id: integration.id });
      if (!parent) throw makeError({ status: 404, message: 'Integration not found' });
      const created = await createCredential({
        ...body,
        resource: { resourceModel: 'Integration', resourceId: integration.id },
        secret,
        expiresAt,
      });
      await claimSubmittedRefreshToken(created.id, owner, secret);
      return created;
    });
    return respond.created(redactCredential(credential));
  },
);
