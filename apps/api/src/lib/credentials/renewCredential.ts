/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, mutex
 */
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';
import { db } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';
import { decryptCredential } from '#/lib/credentials/decryptCredential';
import { fetchCredentialOwner } from '#/lib/credentials/fetchCredentialOwner';
import { saveCredential } from '#/lib/credentials/saveCredential';

export const renewCredential = (
  { id, secretVersion: seenVersion }: Pick<Credential, 'id' | 'secretVersion'>,
  send: ApiSend = fetch,
) =>
  db.withLock(
    { service: 'credentialRenewal', identifier: id },
    async () => {
      const credential = await db.credential.findUniqueOrThrow({ where: { id } });
      const { secretVersion, resourceModel, resourceId, name, method } = credential;
      if (secretVersion !== seenVersion) return credential;

      const owner = await fetchCredentialOwner(credential);
      if (!owner) throw new ApiError('renewal_unsupported', 409);
      const { secret, expiresIn } = await refreshProviderCredential(
        { send },
        { ...owner, secret: await decryptCredential(credential) },
      ).catch(async (error) => {
        if (error instanceof ApiError && error.code === 'renewal_rejected')
          await db.credential.update({
            where: { id },
            data: { authenticationStatus: 'needsAuthentication' },
          });
        throw error;
      });

      return saveCredential({
        replaces: { id, secretVersion },
        resourceModel,
        resourceId,
        name,
        method,
        secret,
        authenticationStatus: 'connected',
        expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
      });
    },
    { onTimeout: () => new ApiError('renewal_in_progress', 409) },
  );
