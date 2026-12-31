/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations
 * @uses none
 */
import { IntegrationFamilyScalarInputSchema, IntegrationFamilyScalarSchema } from '@template/db';

export const INTEGRATION_FAMILY_IMMUTABLE_FIELDS = [
  'ownerModel',
  'userId',
  'organizationId',
  'spaceId',
] as const;

export const integrationFamilyCreateBodySchema = IntegrationFamilyScalarInputSchema.omit({
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
  externalAccountId: true,
});

export const integrationFamilyUpdateBodySchema = IntegrationFamilyScalarInputSchema.pick({
  name: true,
});

export const integrationFamilyReadResponseSchema = IntegrationFamilyScalarSchema;
