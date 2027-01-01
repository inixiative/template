/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { omit } from 'es-toolkit';
import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { credentialSecretFields } from '#/modules/credential/schemas/credentialSchemas';
import { saveCredential } from '#/modules/credential/services/saveCredential';
import { integrationCreateCredentialRoute } from '#/modules/integration/routes/integrationCreateCredential';

export const integrationCreateCredentialController = makeController(
  integrationCreateCredentialRoute,
  async (c, respond) => {
    const { id: resourceId, provider } = contextResource<'integration'>(c);
    const body = c.req.valid('json');
    if (provider && !acceptedCredentialMethods(provider).includes(body.method))
      throw makeError({ status: 400, message: 'Unsupported credential method' });
    validateCredentialSecret(body.method, body.secret, provider ?? '');
    const created = await saveCredential({ resourceModel: 'Integration', resourceId, ...body });
    return respond.created(omit(created, credentialSecretFields));
  },
);
