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
    return { module: 'me', ownerModel: 'User' };
  }

  if (context.type === 'organization' && context.organization) {
    const resolved = contextTypeToOwnerModel('organization', ownerModel);
    return resolved === 'Organization'
      ? {
          module: 'organization',
          ownerModel: resolved,
          path: { id: context.organization.id },
        }
      : {
          module: 'organizationUser',
          ownerModel: resolved,
          path: { id: myOrganizationUser(context.organization.id).id },
        };
  }

  if (context.type === 'space' && context.space) {
    const resolved = contextTypeToOwnerModel('space', ownerModel);
    return resolved === 'Space'
      ? {
          module: 'space',
          ownerModel: resolved,
          path: { id: context.space.id },
        }
      : {
          module: 'spaceUser',
          ownerModel: resolved,
          path: { id: mySpaceUser(context.space.id).id },
        };
  }

  throw new Error(`No scope registered for context: ${context.type}`);
}
