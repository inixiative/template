/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { AccessorName } from '@template/db';
import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const tenantContextToPermissionCheckTarget = (
  context: TenantContext,
): readonly [AccessorName, Record<string, unknown>] => {
  const { auth } = useAppStore.getState();
  if (context.type === 'organization' && context.organization) {
    return ['organization', context.organization];
  }
  if (context.type === 'space' && context.space) {
    return ['space', hydrateRecordForPermissions('space', context.space, auth, context)];
  }
  if (context.type === 'user') {
    return ['user', auth.user ?? {}];
  }
  return ['user', {}];
};
