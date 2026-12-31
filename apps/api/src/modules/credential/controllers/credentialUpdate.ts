/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { fetchCredentialResource } from '#/lib/credentials/fetchCredentialResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { credentialUpdateRoute } from '#/modules/credential/routes/credentialUpdate';
import { replaceCredentialSecret } from '#/modules/credential/services/replaceCredentialSecret';
import {
  claimSubmittedRefreshToken,
  validateSubmittedCredentialSecret,
} from '#/modules/credential/services/validateCredentialSubmission';

export const credentialUpdateController = makeController(
  credentialUpdateRoute,
  async (c, respond) => {
    const record = contextResource<'credential'>(c);
    c.header('Cache-Control', 'no-store');
    const { name, secret, grantedScopes, expiresAt } = c.req.valid('json');
    if (expiresAt && new Date(expiresAt) <= new Date()) {
      throw makeError({ status: 400, message: 'Credential already expired' });
    }
    const credential = await db.txn(async () => {
      const [parent] = await db.findForUpdate(record.resourceModel, { id: record.resourceId });
      if (!parent) {
        throw makeError({
          status: 409,
          message: 'Revoked credentials cannot be reconnected; add a new credential',
        });
      }
      const current = await db.credential.findUnique({ where: { id: record.id } });
      if (!current) {
        throw makeError({
          status: 409,
          message: 'Revoked credentials cannot be reconnected; add a new credential',
        });
      }
      if (secret) {
        const resource = await fetchCredentialResource(current);
        validateSubmittedCredentialSecret(resource.renewalOwner, current.method, secret);
        await claimSubmittedRefreshToken(current.id, resource.renewalOwner, secret);
        return await replaceCredentialSecret(
          current,
          secret,
          expiresAt === undefined ? current.expiresAt : expiresAt,
          {
            ...(name !== undefined ? { name } : {}),
            ...(grantedScopes !== undefined ? { grantedScopes } : {}),
          },
        );
      }
      return await db.credential.update({
        where: { id: current.id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(grantedScopes !== undefined ? { grantedScopes } : {}),
          ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
        },
      });
    });
    return respond.ok(redactCredential(credential));
  },
);
