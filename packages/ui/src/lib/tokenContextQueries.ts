/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

const deleteToken = {
  mutationFn: apiMutation(sdk.token.delete),
};

export const tokenContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
) => {
  const { module, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  return {
    readMany: apiQueryOptions(sdk[module].token.readMany, boundPath),
    create: { mutationFn: apiMutation(sdk[module].token.create, boundPath) },
    delete: deleteToken,
  };
};
