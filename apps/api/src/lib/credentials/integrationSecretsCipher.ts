/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { makeEncryptionService } from '@template/db/lib/encryption/encryptionService';
import { encryptionKeyringFromEnvironment } from '@template/db/lib/encryption/fieldEncryption';
import { z } from 'zod';

export const sealedIntegrationSecretSchema = z.object({
  ciphertext: z.string().min(1),
  version: z.number().int(),
  iv: z.string().min(1),
  authTag: z.string().min(1),
});

export const integrationSecretsCipher = () =>
  makeEncryptionService(encryptionKeyringFromEnvironment('INTEGRATION_SECRETS'));
