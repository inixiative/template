/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:store
 */
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { compact } from 'es-toolkit';

export type TenantOwnerModel = 'User' | 'Organization' | 'Space';

export type MembershipOwnerModel = 'OrganizationUser' | 'SpaceUser';

export type OwnerModel = TenantOwnerModel | MembershipOwnerModel;

export type OwnerColumns<M extends string = OwnerModel> = {
  ownerModel: M;
  userId?: string | null;
  organizationId?: string | null;
  spaceId?: string | null;
};

export const OWNER_MODELS_BY_TENANT_CONTEXT = {
  user: { tenant: 'User', membership: null },
  organization: { tenant: 'Organization', membership: 'OrganizationUser' },
  space: { tenant: 'Space', membership: 'SpaceUser' },
} as const;

type ContextTypeToOwnerModel<T extends AuthenticatedContext['type']> = NonNullable<
  (typeof OWNER_MODELS_BY_TENANT_CONTEXT)[T]['tenant' | 'membership']
>;

export const isTenantOwnerModel = (ownerModel?: string | null): ownerModel is TenantOwnerModel =>
  ownerModel === 'User' || ownerModel === 'Organization' || ownerModel === 'Space';

export const isMembershipOwnerModel = (
  ownerModel?: string | null,
): ownerModel is MembershipOwnerModel =>
  ownerModel === 'OrganizationUser' || ownerModel === 'SpaceUser';

export const isOwnedBy = (record: OwnerColumns<string>, owner: OwnerColumns): boolean =>
  record.ownerModel === owner.ownerModel &&
  (record.organizationId ?? null) === (owner.organizationId ?? null) &&
  (record.spaceId ?? null) === (owner.spaceId ?? null) &&
  (record.userId ?? null) === (owner.userId ?? null);

export const authenticatedContextToOwnerModels = (
  context: AuthenticatedContext,
): readonly OwnerModel[] => {
  const entry = OWNER_MODELS_BY_TENANT_CONTEXT[context.type];
  return compact([entry.tenant, entry.membership]);
};

export const authenticatedContextToTenantOwnerModel = (
  context: AuthenticatedContext,
): TenantOwnerModel => OWNER_MODELS_BY_TENANT_CONTEXT[context.type].tenant;

export const authenticatedContextToMembershipOwnerModel = (
  context: AuthenticatedContext,
): MembershipOwnerModel | null => OWNER_MODELS_BY_TENANT_CONTEXT[context.type].membership;

export const contextTypeToOwnerModel = <T extends AuthenticatedContext['type']>(
  contextType: T,
  ownerModel?: OwnerModel,
): ContextTypeToOwnerModel<T> => {
  const { tenant, membership } = OWNER_MODELS_BY_TENANT_CONTEXT[contextType];
  const allowed: readonly OwnerModel[] = compact([tenant, membership]);
  const resolved = ownerModel ?? tenant;
  if (!allowed.includes(resolved)) {
    throw new Error(`Owner model '${resolved}' is not valid for tenant context '${contextType}'`);
  }
  return resolved as ContextTypeToOwnerModel<T>;
};

export const authenticatedContextToOwnerColumns = (
  context: AuthenticatedContext,
  userId: string | null,
  ownerModel?: OwnerModel,
): OwnerColumns => {
  const resolved = contextTypeToOwnerModel(context.type, ownerModel);
  switch (resolved) {
    case 'User':
      return {
        ownerModel: 'User',
        userId,
        organizationId: null,
        spaceId: null,
      };
    case 'Organization':
      return {
        ownerModel: 'Organization',
        userId: null,
        organizationId: context.organization?.id ?? null,
        spaceId: null,
      };
    case 'OrganizationUser':
      return {
        ownerModel: 'OrganizationUser',
        userId,
        organizationId: context.organization?.id ?? null,
        spaceId: null,
      };
    case 'Space':
      return {
        ownerModel: 'Space',
        userId: null,
        organizationId: context.space?.organizationId ?? context.organization?.id ?? null,
        spaceId: context.space?.id ?? null,
      };
    case 'SpaceUser':
      return {
        ownerModel: 'SpaceUser',
        userId,
        organizationId: context.space?.organizationId ?? context.organization?.id ?? null,
        spaceId: context.space?.id ?? null,
      };
  }
};
