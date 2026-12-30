import { canActOnRecordIfPresent } from '@template/ui/lib/canActOnRecordIfPresent';
import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';

export const checkBad = (permissions: any, auth: any, context: any, space: Record<string, unknown>) =>
  canActOnRecordIfPresent(
    permissions,
    'space',
    hydrateRecordForPermissions('space', space, auth, context),
    'manage',
  );
