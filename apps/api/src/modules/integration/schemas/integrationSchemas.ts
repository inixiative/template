/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations
 * @uses primitive:authz, infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import {
  EntitlementScalarSchema,
  IntegrationFamilyScalarSchema,
  IntegrationScalarInputSchema,
  IntegrationScalarSchema,
} from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { labelledId, lensFor } from '@template/db/lens';
import { entitlementInputsSchema } from '@template/permissions/rebac';

const integrationFamilyRelation = { integrationFamily: labelledId() };

export const labelledIntegration: ModelNarrowing = {
  ...labelledId(),
  relations: integrationFamilyRelation,
};

export const integrationListFilterLens: LensNarrowing = {
  parent: lensFor('Integration'),
  root: { relations: integrationFamilyRelation },
};

export const INTEGRATION_IMMUTABLE_FIELDS = [
  'ownerModel',
  'userId',
  'organizationId',
  'spaceId',
] as const;

export const integrationCreateBodySchema = IntegrationScalarInputSchema.omit({
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
  externalAccountId: true,
}).extend({
  role: z.nativeEnum(Role).nullable().default(null),
  full: z.boolean().default(false),
  entitlements: entitlementInputsSchema.default([]),
});

export const integrationUpdateBodySchema = integrationCreateBodySchema
  .omit({ entitlements: true, integrationFamilyId: true })
  .extend({
    role: z.nativeEnum(Role).nullable(),
    full: z.boolean(),
  })
  .partial();

export const integrationWithFamilySchema = IntegrationScalarSchema.extend({
  integrationFamily: IntegrationFamilyScalarSchema.nullable(),
});

export const integrationReadResponseSchema = integrationWithFamilySchema.extend({
  targetEntitlements: z.array(EntitlementScalarSchema),
});
