/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import { type MeReadManyIntegrationFamiliesData, sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type IntegrationFamilyListQuery = NonNullable<MeReadManyIntegrationFamiliesData['query']>;

export const integrationFamilyContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
) => {
  const { module, ownerModel, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  return {
    owner: { ownerModel },
    readManyQueryKey: (query?: IntegrationFamilyListQuery): QueryKey =>
      apiQueryOptions(sdk[module].integrationFamily.readMany, { ...boundPath, query }).queryKey,
    readMany: apiMutation(sdk[module].integrationFamily.readMany, boundPath),
    create: apiMutation(sdk[module].integrationFamily.create, boundPath),
  };
};
