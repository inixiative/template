/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { contextResource } from '#/lib/context/contextResource';
import { saveCredential } from '#/lib/credentials/credentials';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { integrationCreateCredentialRoute } from '#/modules/integration/routes/integrationCreateCredential';

export const integrationCreateCredentialController = makeController(
  integrationCreateCredentialRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const { id: resourceId, provider } = contextResource<'integration'>(c);
    const body = c.req.valid('json');
    if (provider && !acceptedCredentialMethods(provider).some((m) => m === body.method))
      throw makeError({ status: 400, message: 'Unsupported credential method' });
    validateCredentialSecret(body.method, body.secret, provider ?? '');
    return respond.created(
      await saveCredential({ resourceModel: 'Integration', resourceId, ...body }),
    );
  },
);
