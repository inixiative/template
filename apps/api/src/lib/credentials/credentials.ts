/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, mutex
 */
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { type CredentialSecret, credentialSecretSchema } from '@inixiative/integrations/contracts';
import { refreshProviderCredential } from '@inixiative/integrations/credentials/refreshProviderCredential';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { db } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';
import type {
  CredentialAuthenticationStatus,
  CredentialResourceModel,
} from '@template/db/generated/client/enums';
import { decryptField, encryptField } from '@template/db/lib/encryption/fieldEncryption';
import { requiredPolymorphicFkColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import { z } from 'zod';

const encryptedMetadataSchema = z.object({ iv: z.string(), authTag: z.string() });

export type SaveCredentialInput = {
  replaces?: { id: string; secretVersion: number };
  resourceModel: CredentialResourceModel;
  resourceId: string;
  name: string;
  method: string;
  secret: CredentialSecret;
  grantedScopes?: string[];
  expiresAt?: string | Date | null;
  authenticationStatus?: CredentialAuthenticationStatus;
};

export const saveCredential = async ({
  replaces,
  resourceModel,
  resourceId,
  secret,
  expiresAt,
  authenticationStatus = 'connected',
  ...data
}: SaveCredentialInput) => {
  const id = replaces?.id ?? Bun.randomUUIDv7();
  const values = {
    ...data,
    ...(await encryptField('credential', 'secrets', { id, resourceId, secrets: secret })),
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    authenticationStatus,
  };
  if (replaces)
    return db.credential.update({
      where: replaces,
      data: { ...values, secretVersion: { increment: 1 } },
    });
  return db.credential.create({
    data: {
      ...values,
      id,
      resourceModel,
      resourceId,
      [requiredPolymorphicFkColumn('Credential', 'resourceModel', resourceModel)]: resourceId,
    },
  });
};

export const decryptCredential = async (credential: Credential) =>
  credentialSecretSchema.parse(
    await decryptField('credential', 'secrets', {
      ...credential,
      encryptedSecretsMetadata: encryptedMetadataSchema.parse(credential.encryptedSecretsMetadata),
    }),
  );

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
        expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
      });
    },
    { onTimeout: () => new ApiError('renewal_in_progress', 409) },
  );
