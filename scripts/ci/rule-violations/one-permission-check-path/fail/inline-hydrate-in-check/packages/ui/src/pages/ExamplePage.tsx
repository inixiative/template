import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';

export const badInlineHydrate = (
  permissions: { check: (m: string, r: Record<string, unknown>, a: string) => boolean },
  record: Record<string, unknown>,
) => permissions.check('project', hydrateRecordForPermissions('project', record), 'manage');
