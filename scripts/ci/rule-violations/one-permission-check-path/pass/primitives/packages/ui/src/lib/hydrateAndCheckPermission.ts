import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';

export const hydrateAndCheckPermission = (
  permissions: { check: (m: string, r: Record<string, unknown>, a: string) => boolean },
  model: string,
  record: Record<string, unknown>,
  action: string,
) => permissions.check(model, hydrateRecordForPermissions(model, record), action);
