/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations
 * @uses primitive:authz
 */
import { z } from '@hono/zod-openapi';
import {
  EntitlementScalarSchema,
  IntegrationScalarInputSchema,
  IntegrationScalarSchema,
} from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { entitlementInputsSchema } from '@template/permissions/rebac';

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

export const integrationReadResponseSchema = IntegrationScalarSchema.extend({
  targetEntitlements: z.array(EntitlementScalarSchema),
});
