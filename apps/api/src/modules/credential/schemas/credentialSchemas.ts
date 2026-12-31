/**
 * @atlas
 * @kind schema
 * @partOf feature:credentials
 * @uses primitive:routeTemplates
 */
import { credentialSecretSchema } from '@inixiative/integrations/contracts';
import { CredentialScalarInputSchema, CredentialScalarSchema } from '@template/db';
import { expiryInputSchema } from '#/lib/routeTemplates';

export const credentialSecretFields = [
  'encryptedSecrets',
  'encryptedSecretsMetadata',
  'encryptedSecretsKeyVersion',
] as const;

export const credentialSecretOmit = {
  encryptedSecrets: true,
  encryptedSecretsMetadata: true,
  encryptedSecretsKeyVersion: true,
} as const;

export const credentialCreateBodySchema = CredentialScalarInputSchema.pick({
  name: true,
  method: true,
  grantedScopes: true,
}).extend({
  secret: credentialSecretSchema,
  expiresAt: expiryInputSchema.optional(),
});

export const credentialResponseSchema = CredentialScalarSchema.omit(credentialSecretOmit);
