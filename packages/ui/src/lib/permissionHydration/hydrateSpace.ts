/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import {
  asRecord,
  hydrateOrganizationRef,
  type PermissionHydrationAuth,
  stringField,
  type UnknownRecord,
} from '@template/ui/lib/permissionHydration/refs';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const hydrateSpace = (
  space: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  const existingOrg = asRecord(space.organization);
  if (existingOrg) return space;
  const organizationId = stringField(space, 'organizationId');
  if (!organizationId) return space;
  return {
    ...space,
    organization: hydrateOrganizationRef(organizationId, auth, context),
  };
};
