/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import { hydrateOwnedRecord } from '@template/ui/lib/permissionHydration/hydrateOwnedRecord';
import {
  asRecord,
  type PermissionHydrationAuth,
  type UnknownRecord,
} from '@template/ui/lib/permissionHydration/refs';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const hydrateProjectIntegration = (
  record: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  const existingProject = asRecord(record.project);
  const existingIntegration = asRecord(record.integration);
  return {
    ...record,
    ...(existingProject ? { project: hydrateOwnedRecord(existingProject, auth, context) } : {}),
    ...(existingIntegration
      ? { integration: hydrateOwnedRecord(existingIntegration, auth, context) }
      : {}),
  };
};
