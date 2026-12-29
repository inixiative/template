/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

const deleteWebhook = {
  mutationFn: apiMutation(sdk.webhookSubscription.delete),
};

export const webhookContextQueries = (context: TenantContext) => {
  const { module, path } = ownerOperationTarget(context);
  const boundPath = path ? { path } : undefined;
  return {
    readMany: apiQueryOptions(sdk[module].webhookSubscription.readMany, boundPath),
    create: {
      mutationFn: apiMutation(sdk[module].webhookSubscription.create, boundPath),
    },
    delete: deleteWebhook,
  };
};
