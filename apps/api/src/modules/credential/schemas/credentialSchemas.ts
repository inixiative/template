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

export const credentialUpdateBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  secret: credentialSecretSchema.optional(),
  grantedScopes: z.array(z.string().min(1).max(200)).max(100).optional(),
  expiresAt: z.iso.datetime().nullable().optional(),
});

export const credentialUpdateBodyRefinement = (body: unknown, context: z.RefinementCtx) => {
  const { name, secret, grantedScopes, expiresAt } = body as z.infer<
    typeof credentialUpdateBodySchema
  >;
  if (
    name === undefined &&
    secret === undefined &&
    grantedScopes === undefined &&
    expiresAt === undefined
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Send a new name, secret, scopes, or expiry to update',
    });
  }
};

export const credentialResponseSchema = CredentialScalarSchema.omit({
  encryptedSecrets: true,
  encryptedSecretsMetadata: true,
  encryptedSecretsKeyVersion: true,
}).strip();
