/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses none
 */
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { integrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const integrationContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
) => integrationOwnerQueries(ownerOperationTarget(context, options?.ownerModel));
