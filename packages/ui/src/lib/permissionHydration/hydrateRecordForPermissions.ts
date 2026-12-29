/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import { type AccessorName, type ModelName, toModelName } from '@template/db/utils/modelNames';
import {
  hydrateOrganizationUser,
  hydrateSpaceUser,
} from '@template/ui/lib/permissionHydration/hydrateMember';
import { hydrateOwnedRecord } from '@template/ui/lib/permissionHydration/hydrateOwnedRecord';
import { hydrateProjectIntegration } from '@template/ui/lib/permissionHydration/hydrateProjectIntegration';
import { hydrateSpace } from '@template/ui/lib/permissionHydration/hydrateSpace';
import type {
  PermissionHydrationAuth,
  UnknownRecord,
} from '@template/ui/lib/permissionHydration/refs';
import type { TenantContext } from '@template/ui/store/types/tenant';

/**
 * Hydrates a flat frontend scalar record with parent/owner relations from Zustand store state
 * so client-side `permissions.check(...)` walks every relation identically to backend `hydrate()`
 * (e.g. `Space.organization`, `OrganizationUser.user/organization`,
 * `SpaceUser.user/space.organization`, owned models, and `ProjectIntegration.project/integration`).
 */
export const hydrateRecordForPermissions = (
  model: AccessorName | ModelName,
  record: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  switch (toModelName(model)) {
    case 'User':
    case 'Organization':
      return record;
    case 'Space':
      return hydrateSpace(record, auth, context);
    case 'OrganizationUser':
      return hydrateOrganizationUser(record, auth, context);
    case 'SpaceUser':
      return hydrateSpaceUser(record, auth, context);
    case 'ProjectIntegration':
      return hydrateProjectIntegration(record, auth, context);
    default:
      return hydrateOwnedRecord(record, auth, context);
  }
};
