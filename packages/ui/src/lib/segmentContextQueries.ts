/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const segmentContextQueries = (context: TenantContext) => {
  const { module, path } = ownerOperationTarget(context);
  const boundPath = path ? { path } : undefined;
  return {
    owned: apiQueryOptions(sdk[module].segment.readMany, boundPath),
    memberships: apiQueryOptions(sdk[module].segmentMembership.readMany, boundPath),
    lens: apiQueryOptions(sdk[module].segment.readLens, boundPath),
  };
};
