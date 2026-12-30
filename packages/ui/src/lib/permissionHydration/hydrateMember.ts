/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import { hydrateSpace } from '@template/ui/lib/permissionHydration/hydrateSpace';
import {
  asRecord,
  organizationRefWhenMissing,
  type PermissionHydrationAuth,
  stringField,
  type UnknownRecord,
  userRefWhenMissing,
} from '@template/ui/lib/permissionHydration/refs';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const hydrateOrganizationUser = (
  organizationUser: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  const userId = stringField(organizationUser, 'userId');
  const organizationId = stringField(organizationUser, 'organizationId');
  return {
    ...organizationUser,
    ...userRefWhenMissing(organizationUser, userId, auth),
    ...organizationRefWhenMissing(organizationUser, organizationId, auth, context),
  };
};

export const hydrateSpaceUser = (
  spaceUser: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  const userId = stringField(spaceUser, 'userId');
  const organizationId = stringField(spaceUser, 'organizationId');
  const spaceId = stringField(spaceUser, 'spaceId');
  const existingSpace = asRecord(spaceUser.space);
  const rawSpace =
    existingSpace ??
    (spaceId
      ? (((context?.space?.id === spaceId ? context.space : auth.spaces?.[spaceId]) as
          | UnknownRecord
          | undefined) ?? {
          id: spaceId,
          ...(organizationId ? { organizationId } : {}),
        })
      : null);

  return {
    ...spaceUser,
    ...userRefWhenMissing(spaceUser, userId, auth),
    ...organizationRefWhenMissing(spaceUser, organizationId, auth, context),
    ...(rawSpace ? { space: hydrateSpace(rawSpace, auth, context) } : {}),
  };
};
