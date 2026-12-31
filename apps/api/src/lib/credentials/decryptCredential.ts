/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { credentialSecretSchema } from '@inixiative/integrations/contracts';
import type { Credential } from '@template/db/generated/client/client';
import { decryptField } from '@template/db/lib/encryption/fieldEncryption';
import { z } from 'zod';
import { makeError } from '#/lib/errors';

export const decryptCredential = async (credential: Credential) => {
  const { encryptedSecrets, encryptedSecretsKeyVersion } = credential;
  if (encryptedSecrets === null || encryptedSecretsKeyVersion === null)
    throw makeError({ status: 409, message: 'This credential is not signed in yet' });
  return credentialSecretSchema.parse(
    await decryptField('credential', 'secrets', {
      ...credential,
      encryptedSecrets,
      encryptedSecretsKeyVersion,
      encryptedSecretsMetadata: z
        .object({ iv: z.string(), authTag: z.string() })
        .parse(credential.encryptedSecretsMetadata),
    }),
  );
};
