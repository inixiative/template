import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';

export const tenantContextToPermissionCheckTarget = (space: Record<string, unknown>) =>
  ['space', hydrateRecordForPermissions('space', space)] as const;
