/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { AccessorName } from '@template/db';
import type { ActionRule } from '@template/permissions/rebac/types';
import type { PermissionsSlice } from '@template/ui/store/types';

export const canActOnRecordIfPresent = (
  permissions: PermissionsSlice['permissions'],
  model: AccessorName,
  record: Record<string, unknown> | null | undefined,
  action: ActionRule,
): boolean => {
  if (!record) return false;
  return permissions.check(model, record, action);
};
