/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { IntegrationOwnerModel, Role } from '@template/db/generated/client/enums';
import {
  BIND_NAME_BY_OWNER_MODEL,
  BINDABLE_OWNER_MODELS,
  type BindableOwnerModel,
  isBindableOwnerModel,
  polymorphicBindings,
} from '@template/db/registries/polymorphicAxisPointsAt';
import { modelOfResource } from '@template/db/utils/modelNames';
import {
  type ActorRequirement,
  resourceDelegationActions,
  schemaMap,
} from '@template/permissions/rebac';
import { grantsOfActorRequirement } from '@template/permissions/rebac/actorRequirementParts';
import { roleHierarchy, roleToStandardAction } from '@template/permissions/roles/shared';
import { mapValues } from 'es-toolkit';

export type DelegateRoleOrFullWhere =
  | { full: true }
  | { OR: [{ full: true }, { role: { in: Role[] } }] };

type DelegateOwnerWhereByModel = {
  User: { ownerModel: 'User'; userId: string | { in: string[] } };
  Organization: { ownerModel: 'Organization'; organizationId: string };
  Space: { ownerModel: 'Space'; spaceId: string };
  OrganizationUser: { ownerModel: 'OrganizationUser'; organizationId: string; userId: string };
  SpaceUser: { ownerModel: 'SpaceUser'; organizationId: string; spaceId: string; userId: string };
};

export type DelegateOwnerWhere = DelegateOwnerWhereByModel[IntegrationOwnerModel] &
  Partial<DelegateRoleOrFullWhere>;

export const delegateRoleOrFullWhere = (roles: Iterable<Role>): DelegateRoleOrFullWhere => {
  const roleList = [...roles];
  return roleList.length === 0
    ? { full: true }
    : { OR: [{ full: true }, { role: { in: roleList } }] };
};

const rolesHoldingAction = (resource: string, action: string): Role[] => {
  const delegatedActions = resourceDelegationActions(schemaMap, resource, action);
  return roleHierarchy.filter((role) => delegatedActions.has(roleToStandardAction(role)));
};

export const addGrantRoles = (
  map: Map<string, Set<Role>>,
  id: string,
  roles: Iterable<Role>,
): void => {
  let set = map.get(id);
  if (!set) {
    set = new Set();
    map.set(id, set);
  }
  for (const role of roles) set.add(role);
};

export const collectGrantRolesByOwnerModel = (
  requirement: ActorRequirement,
): Record<BindableOwnerModel, Map<string, Set<Role>>> => {
  const rolesByOwnerModel = mapValues(
    BIND_NAME_BY_OWNER_MODEL,
    () => new Map<string, Set<Role>>(),
  ) as Record<BindableOwnerModel, Map<string, Set<Role>>>;

  for (const grant of grantsOfActorRequirement(requirement)) {
    const ownerModel = modelOfResource(grant.resource);
    // why: no non-superadmin permix holds a resource-wide grant, and non-bindable models are admitted via entitlements.
    if (!isBindableOwnerModel(ownerModel) || grant.id === null) continue;
    const roles = rolesHoldingAction(grant.resource, grant.action);
    if (roles.length > 0) addGrantRoles(rolesByOwnerModel[ownerModel], grant.id, roles);
  }
  return rolesByOwnerModel;
};

export const ownerWheresForStaticGrants = (
  rolesByOwnerModel: Record<BindableOwnerModel, ReadonlyMap<string, ReadonlySet<Role>>>,
  organizationUserRows: readonly { organizationId: string; userId: string }[],
  spaceUserRows: readonly { organizationId: string; spaceId: string; userId: string }[],
): DelegateOwnerWhere[] => {
  const ownerWheres: DelegateOwnerWhere[] = [];
  for (const ownerModel of BINDABLE_OWNER_MODELS) {
    for (const [ownerId, roles] of rolesByOwnerModel[ownerModel]) {
      ownerWheres.push({
        ownerModel,
        ...polymorphicBindings(ownerModel, ownerId),
        ...delegateRoleOrFullWhere(roles),
      } as DelegateOwnerWhere);
    }
  }
  for (const { organizationId, userId } of organizationUserRows) {
    const roles = rolesByOwnerModel.Organization.get(organizationId);
    if (roles) {
      ownerWheres.push({
        ownerModel: 'OrganizationUser',
        organizationId,
        userId,
        ...delegateRoleOrFullWhere(roles),
      });
    }
  }
  for (const { organizationId, spaceId, userId } of spaceUserRows) {
    const roles = rolesByOwnerModel.Space.get(spaceId);
    if (roles) {
      ownerWheres.push({
        ownerModel: 'SpaceUser',
        organizationId,
        spaceId,
        userId,
        ...delegateRoleOrFullWhere(roles),
      });
    }
  }
  return ownerWheres;
};
