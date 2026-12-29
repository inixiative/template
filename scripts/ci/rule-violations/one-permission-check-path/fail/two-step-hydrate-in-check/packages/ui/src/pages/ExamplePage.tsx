import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';

export const badTwoStepHydrate = (
  permissions: { check: (m: string, r: Record<string, unknown>, a: string) => boolean },
  record: Record<string, unknown>,
) => {
  const hydrated = hydrateRecordForPermissions('project', record);
  return permissions.check('project', hydrated, 'create');
};
