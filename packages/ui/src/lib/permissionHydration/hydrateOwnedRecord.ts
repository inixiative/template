/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import {
  hydrateOrganizationUser,
  hydrateSpaceUser,
} from '@template/ui/lib/permissionHydration/hydrateMember';
import { hydrateSpace } from '@template/ui/lib/permissionHydration/hydrateSpace';
import {
  asRecord,
  findOrganizationUser,
  findSpaceUser,
  organizationRefWhenMissing,
  type PermissionHydrationAuth,
  stringField,
  type UnknownRecord,
  userRefWhenMissing,
} from '@template/ui/lib/permissionHydration/refs';
import type { TenantContext } from '@template/ui/store/types/tenant';

export const hydrateOwnedRecord = (
  record: UnknownRecord,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  const ownerModel = stringField(record, 'ownerModel');
  const userId = stringField(record, 'userId');
  const organizationId = stringField(record, 'organizationId');
  const spaceId = stringField(record, 'spaceId');

  const existingSpace = asRecord(record.space);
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

  const existingOrgUser = asRecord(record.organizationUser);
  const needsOrgUser =
    Boolean(existingOrgUser) ||
    (organizationId !== null &&
      userId !== null &&
      (ownerModel === 'OrganizationUser' || (ownerModel === null && spaceId === null)));

  const existingSpaceUser = asRecord(record.spaceUser);
  const needsSpaceUser =
    Boolean(existingSpaceUser) ||
    (spaceId !== null && userId !== null && (ownerModel === 'SpaceUser' || ownerModel === null));

  return {
    ...record,
    ...userRefWhenMissing(record, userId, auth),
    ...organizationRefWhenMissing(record, organizationId, auth, context),
    ...(rawSpace ? { space: hydrateSpace(rawSpace, auth, context) } : {}),
    ...(needsOrgUser && organizationId && userId
      ? {
          organizationUser: hydrateOrganizationUser(
            existingOrgUser ?? findOrganizationUser(auth, organizationId, userId),
            auth,
            context,
          ),
        }
      : {}),
    ...(needsSpaceUser && spaceId && userId
      ? {
          spaceUser: hydrateSpaceUser(
            existingSpaceUser ?? findSpaceUser(auth, spaceId, userId, organizationId),
            auth,
            context,
          ),
        }
      : {}),
  };
};
