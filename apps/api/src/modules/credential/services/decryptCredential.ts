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

const encryptedMetadataSchema = z.object({ iv: z.string(), authTag: z.string() });

export const decryptCredential = async (credential: Credential) =>
  credentialSecretSchema.parse(
    await decryptField('credential', 'secrets', {
      ...credential,
      encryptedSecretsMetadata: encryptedMetadataSchema.parse(credential.encryptedSecretsMetadata),
    }),
  );
