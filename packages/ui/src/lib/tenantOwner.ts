/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:store
 */
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import type { AuthenticatedContext, TenantContext } from '@template/ui/store/types/tenant';

export type TenantOwnerModel = 'User' | 'Organization' | 'Space' | 'OrganizationUser' | 'SpaceUser';

export type OwnerKeys = {
  ownerModel: TenantOwnerModel;
  userId: string | null;
  organizationId: string | null;
  spaceId: string | null;
};

export type OwnedRecordKeys = {
  ownerModel: string;
  userId?: string | null;
  organizationId?: string | null;
  spaceId?: string | null;
};

export const hasAuthenticatedContext = (
  context: TenantContext,
  userId: string | null,
): context is AuthenticatedContext => {
  if (context.type === 'user') return userId !== null;
  if (context.type === 'organization') return Boolean(context.organization);
  if (context.type === 'space') return Boolean(context.space);
  return false;
};

export const ownerForTenantContext = (
  context: AuthenticatedContext,
  userId: string | null,
  ownership?: MyMembershipOwnership,
): OwnerKeys => {
  if (context.type === 'user') {
    return {
      ownerModel: 'User',
      userId,
      organizationId: null,
      spaceId: null,
    };
  }
  if (context.type === 'organization') {
    const organizationId = context.organization?.id ?? null;
    if (ownership?.ownedByMyMembership) {
      return {
        ownerModel: 'OrganizationUser',
        userId,
        organizationId,
        spaceId: null,
      };
    }
    return {
      ownerModel: 'Organization',
      userId: null,
      organizationId,
      spaceId: null,
    };
  }
  const spaceId = context.space?.id ?? null;
  const organizationId = context.space?.organizationId ?? context.organization?.id ?? null;
  if (ownership?.ownedByMyMembership) {
    return {
      ownerModel: 'SpaceUser',
      userId,
      organizationId,
      spaceId,
    };
  }
  return {
    ownerModel: 'Space',
    userId: null,
    organizationId,
    spaceId,
  };
};

export const isOwnedBy = (record: OwnedRecordKeys, owner: OwnerKeys): boolean =>
  record.ownerModel === owner.ownerModel &&
  (record.organizationId ?? null) === owner.organizationId &&
  (record.spaceId ?? null) === owner.spaceId &&
  (record.userId ?? null) === owner.userId;

export const tenantOwnerScopeKey = (
  context: AuthenticatedContext,
  userId: string | null,
  ownership?: MyMembershipOwnership,
): string => {
  const owner = ownerForTenantContext(context, userId, ownership);
  return `${owner.ownerModel}:${owner.organizationId ?? ''}:${owner.spaceId ?? ''}:${owner.userId ?? ''}`;
};
