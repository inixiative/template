/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations
 * @uses infrastructure:redis, infrastructure:prisma
 */
import { createHash } from 'node:crypto';
import { integrationFamilySchema, providerSchema } from '@inixiative/integrations/contracts';
import { redisNamespace } from '@template/db';
import { IntegrationOwnerModel } from '@template/db/generated/client/enums';
import { z } from 'zod';

export const oauthStateLifetime = 600;

export const oauthOwnerSchema = z.strictObject({
  ownerModel: z.nativeEnum(IntegrationOwnerModel),
  userId: z.uuid().nullable(),
  organizationId: z.uuid().nullable(),
  spaceId: z.uuid().nullable(),
});

export const oauthTargetSchema = z.union([
  z.strictObject({
    integrationFamily: integrationFamilySchema,
    products: z.array(providerSchema).min(1),
  }),
  z.strictObject({
    provider: providerSchema,
  }),
]);

export const oauthStateRecordSchema = z.strictObject({
  actorUserId: z.uuid(),
  owner: oauthOwnerSchema,
  target: oauthTargetSchema,
  integrationFamilyId: z.uuid().optional(),
  codeVerifier: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
});

export type OAuthTarget = z.infer<typeof oauthTargetSchema>;
export type OAuthStateRecord = z.infer<typeof oauthStateRecordSchema>;

export const oauthStateHash = (state: string) => createHash('sha256').update(state).digest('hex');

export const oauthStateKey = (hash: string) => `${redisNamespace.oauthState}:${hash}`;

export const oauthStateAad = (hash: string) => `oauthState:${hash}`;
