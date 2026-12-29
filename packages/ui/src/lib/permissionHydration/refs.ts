/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import type { AuthSlice } from '@template/ui/store/types/auth';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type PermissionHydrationAuth = Pick<
  AuthSlice['auth'],
  'user' | 'organizations' | 'organizationUsers' | 'spaces' | 'spaceUsers'
>;

export type UnknownRecord = Record<string, unknown>;

export const asRecord = (value: unknown): UnknownRecord | null =>
  value && typeof value === 'object' ? (value as UnknownRecord) : null;

export const stringField = (record: UnknownRecord, field: string): string | null => {
  const value = record[field];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

export const hydrateUserRef = (userId: string, auth: PermissionHydrationAuth): UnknownRecord =>
  auth.user?.id === userId ? (auth.user as UnknownRecord) : { id: userId };

export const hydrateOrganizationRef = (
  organizationId: string,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  if (context?.organization?.id === organizationId) {
    return context.organization as UnknownRecord;
  }
  const fromStore = auth.organizations?.[organizationId];
  return fromStore ? (fromStore as UnknownRecord) : { id: organizationId };
};

export const userRefWhenMissing = (
  record: UnknownRecord,
  userId: string | null,
  auth: PermissionHydrationAuth,
): UnknownRecord => {
  if (record.user) return {};
  if (userId) return { user: hydrateUserRef(userId, auth) };
  return {};
};

export const organizationRefWhenMissing = (
  record: UnknownRecord,
  organizationId: string | null,
  auth: PermissionHydrationAuth,
  context?: TenantContext,
): UnknownRecord => {
  if (record.organization) return {};
  if (organizationId)
    return { organization: hydrateOrganizationRef(organizationId, auth, context) };
  return {};
};

export const findOrganizationUser = (
  auth: PermissionHydrationAuth,
  organizationId: string,
  userId: string,
): UnknownRecord => {
  const found = Object.values(auth.organizationUsers ?? {}).find(
    (member) => member.organizationId === organizationId && member.userId === userId,
  );
  return found ? (found as UnknownRecord) : { organizationId, userId };
};

export const findSpaceUser = (
  auth: PermissionHydrationAuth,
  spaceId: string,
  userId: string,
  organizationId: string | null,
): UnknownRecord => {
  const found = Object.values(auth.spaceUsers ?? {}).find(
    (member) => member.spaceId === spaceId && member.userId === userId,
  );
  return found
    ? (found as UnknownRecord)
    : { spaceId, userId, ...(organizationId ? { organizationId } : {}) };
};
