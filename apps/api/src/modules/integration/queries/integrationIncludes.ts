/**
 * @atlas
 * @kind query
 * @partOf feature:integrations
 * @uses primitive:authz
 */
import { includeTargetEntitlements, type Prisma } from '@template/db';

export const includeIntegrationFamily = {
  integrationFamily: true,
} as const satisfies Prisma.IntegrationInclude;

export const includeIntegrationResponse = {
  ...includeIntegrationFamily,
  ...includeTargetEntitlements('Integration'),
} as const satisfies Prisma.IntegrationInclude;
