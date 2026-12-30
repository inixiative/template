/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses none
 */
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { buildIntegrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const integrationContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
) => {
  const { ownerModel, module, path } = ownerOperationTarget(context, options?.ownerModel);
  return buildIntegrationOwnerQueries(ownerModel, module, path);
};
