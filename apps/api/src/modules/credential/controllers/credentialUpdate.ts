/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { saveCredential } from '#/lib/credentials/saveCredential';
import { makeController } from '#/lib/utils/makeController';
import { credentialUpdateRoute } from '#/modules/credential/routes/credentialUpdate';
import { validateCredentialSubmission } from '#/modules/credential/validations/validateCredentialSubmission';

export const credentialUpdateController = makeController(
  credentialUpdateRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const credential = contextResource<'credential'>(c);
    const { id, secretVersion, resourceModel, resourceId, method } = credential;
    const { secret, ...changes } = c.req.valid('json');
    if (!secret) return respond.ok(await db.credential.update({ where: { id }, data: changes }));
    await validateCredentialSubmission(credential, method, secret);
    const updated = await saveCredential({
      replaces: { id, secretVersion },
      resourceModel,
      resourceId,
      method,
      secret,
      name: changes.name ?? credential.name,
      grantedScopes: changes.grantedScopes,
      expiresAt: changes.expiresAt === undefined ? credential.expiresAt : changes.expiresAt,
    });
    return respond.ok(updated);
  },
);
