/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, mutex
 */
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { db } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';
import { decryptCredential } from '#/modules/credential/services/decryptCredential';
import { saveCredential } from '#/modules/credential/services/saveCredential';

const fetchRenewalOwner = async ({
  resourceModel,
  resourceId: id,
}: Pick<Credential, 'resourceModel' | 'resourceId'>): Promise<RenewalOwner | null> => {
  if (resourceModel === 'IntegrationFamily') {
    const { key } = await db.integrationFamily.findUniqueOrThrow({ where: { id } });
    return { integrationFamily: key };
  }
  const { provider } = await db.integration.findUniqueOrThrow({ where: { id } });
  return provider ? { provider } : null;
};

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

      const owner = await fetchRenewalOwner(credential);
      if (!owner) throw new ApiError('renewal_unsupported', 409);
      const { secret, expiresIn } = await refreshProviderCredential(
        { send },
        { ...owner, secret: await decryptCredential(credential) },
      ).catch(async (error) => {
        if (error instanceof ApiError && error.code === 'renewal_rejected')
          await db.credential.update({
            where: { id },
            data: { status: 'rejected' },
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
        expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
      });
    },
    { onTimeout: () => new ApiError('renewal_in_progress', 409) },
  );
