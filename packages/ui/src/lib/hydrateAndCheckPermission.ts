/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { AccessorName } from '@template/db';
import type { ActionRule } from '@template/permissions/rebac/types';
import {
  hydrateRecordForPermissions,
  type PermissionHydrationAuth,
} from '@template/ui/lib/permissionHydration';
import type { PermissionsSlice } from '@template/ui/store/types/permissions';
import type { TenantContext } from '@template/ui/store/types/tenant';

/**
 * Hydrate a frontend record with parent/owner relations from auth/tenant state and evaluate
 * `permissions.check(model, hydrated, action)` in one call. Returns `false` when `record` is
 * nullish. Use this instead of manually calling `hydrateRecordForPermissions` before
 * `permissions.check`.
 */
export const hydrateAndCheckPermission = (
  permissions: PermissionsSlice['permissions'],
  model: AccessorName,
  record: Record<string, unknown> | null | undefined,
  action: ActionRule,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): boolean => {
  if (!record) return false;
  return permissions.check(
    model,
    hydrateRecordForPermissions(model, record, auth, context),
    action,
  );
};
