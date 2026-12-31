/**
 * @atlas
 * @kind schema
 * @partOf feature:credentials
 */
import { z } from '@hono/zod-openapi';
import { credentialMethodSchema, credentialSecretSchema } from '@inixiative/integrations/contracts';
import { CredentialScalarSchema } from '@template/db';

export const credentialCreateBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  method: credentialMethodSchema,
  secret: credentialSecretSchema,
  grantedScopes: z.array(z.string().min(1).max(200)).max(100).optional(),
  expiresAt: z.iso.datetime().nullable().optional(),
});

export const credentialResponseSchema = CredentialScalarSchema.omit({
  encryptedSecrets: true,
  encryptedSecretsMetadata: true,
  encryptedSecretsKeyVersion: true,
}).strip();
