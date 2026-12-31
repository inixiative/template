/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { omit } from 'es-toolkit';
import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { credentialSecretFields } from '#/modules/credential/schemas/credentialSchemas';
import { saveCredential } from '#/modules/credential/services/saveCredential';
import { integrationFamilyCreateCredentialRoute } from '#/modules/integrationFamily/routes/integrationFamilyCreateCredential';

export const integrationFamilyCreateCredentialController = makeController(
  integrationFamilyCreateCredentialRoute,
  async (c, respond) => {
    const { id: resourceId, key } = contextResource<'integrationFamily'>(c);
    const body = c.req.valid('json');
    const family = integrationFamilyDefinition(key);
    if (family && !family.authMethods.includes(body.method))
      throw makeError({ status: 400, message: 'Unsupported credential method' });
    validateCredentialSecret(body.method, body.secret, '');
    const created = await saveCredential({
      resourceModel: 'IntegrationFamily',
      resourceId,
      ...body,
    });
    return respond.created(omit(created, credentialSecretFields));
  },
);
