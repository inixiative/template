/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:credentials
 */
import { contextResource } from '#/lib/context/contextResource';
import { saveCredential } from '#/lib/credentials/saveCredential';
import { makeController } from '#/lib/utils/makeController';
import { validateCredentialSubmission } from '#/modules/credential/validations/validateCredentialSubmission';
import { integrationCreateCredentialRoute } from '#/modules/integration/routes/integrationCreateCredential';

export const integrationCreateCredentialController = makeController(
  integrationCreateCredentialRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const { id: resourceId } = contextResource<'integration'>(c);
    const resource = { resourceModel: 'Integration' as const, resourceId };
    const body = c.req.valid('json');
    await validateCredentialSubmission(resource, body.method, body.secret);
    return respond.created(await saveCredential({ ...resource, ...body }));
  },
);
