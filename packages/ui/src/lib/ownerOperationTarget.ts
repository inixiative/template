/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:store
 */
import {
  contextTypeToOwnerModel,
  type OwnerModel,
  type TenantOwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type TenantOwnerModule = 'me' | 'organization' | 'space';
export type OwnerModule = TenantOwnerModule | 'organizationUser' | 'spaceUser';

export type OwnerOperationTarget<
  M extends OwnerModel = OwnerModel,
  Mod extends OwnerModule = OwnerModule,
> = {
  module: Mod;
  ownerModel: M;
  path?: { id: string };
};

const OWNER_MODULE_BY_MODEL = {
  User: 'me',
  Organization: 'organization',
  OrganizationUser: 'organizationUser',
  Space: 'space',
  SpaceUser: 'spaceUser',
} as const satisfies Record<OwnerModel, OwnerModule>;

export function ownerOperationTargetFor(ownerModel: 'User'): OwnerOperationTarget<'User', 'me'>;
export function ownerOperationTargetFor<M extends Exclude<OwnerModel, 'User'>>(
  ownerModel: M,
  id: string,
): OwnerOperationTarget<M, (typeof OWNER_MODULE_BY_MODEL)[M]> & { path: { id: string } };
export function ownerOperationTargetFor(ownerModel: OwnerModel, id?: string): OwnerOperationTarget {
  if (ownerModel === 'User') {
    return { module: OWNER_MODULE_BY_MODEL.User, ownerModel: 'User' };
  }
  if (!id) throw new Error(`Missing id for owner model: ${ownerModel}`);
  return { module: OWNER_MODULE_BY_MODEL[ownerModel], ownerModel, path: { id } };
}

export function ownerOperationTarget(
  context: TenantContext,
): OwnerOperationTarget<TenantOwnerModel, TenantOwnerModule>;
export function ownerOperationTarget(
  context: TenantContext,
  ownerModel: OwnerModel | undefined,
): OwnerOperationTarget<OwnerModel, OwnerModule>;
export function ownerOperationTarget(
  context: TenantContext,
  ownerModel?: OwnerModel,
): OwnerOperationTarget {
  if (context.type === 'user') {
    if (!useAppStore.getState().auth.user) {
      throw new Error('No scope registered for context: user');
    }
    contextTypeToOwnerModel('user', ownerModel);
    return ownerOperationTargetFor('User');
  }

  if (context.type === 'organization' && context.organization) {
    const resolved = contextTypeToOwnerModel('organization', ownerModel);
    const id =
      resolved === 'Organization'
        ? context.organization.id
        : myOrganizationUser(context.organization.id).id;
    return ownerOperationTargetFor(resolved, id);
  }

  if (context.type === 'space' && context.space) {
    const resolved = contextTypeToOwnerModel('space', ownerModel);
    const id = resolved === 'Space' ? context.space.id : mySpaceUser(context.space.id).id;
    return ownerOperationTargetFor(resolved, id);
  }

  throw new Error(`No scope registered for context: ${context.type}`);
}
