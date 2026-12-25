/**
 * @atlas
 * @kind query
 * @partOf feature:integrations
 * @uses primitive:authz
 */
import { includeTargetEntitlements, type Prisma } from '@template/db';

export const includeIntegrationResponse = {
  ...includeTargetEntitlements('Integration'),
  integrationFamily: true,
} as const satisfies Prisma.IntegrationInclude;
