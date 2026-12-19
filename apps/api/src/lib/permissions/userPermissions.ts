/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { UserWithRelations } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import {
  ActorModel,
  actorFromRecordOmittingSensitiveFields,
  installPermissions,
  isSuperadmin,
  permissionsOfUser,
} from '@template/permissions';
import { createPermissions, type Permix } from '@template/permissions/client';
import type { TokenWithRelations } from '#/lib/context/types';
import {
  fetchPermissionsOfDelegateOwner,
  narrowOwnerPermissionsToDelegate,
} from '#/lib/permissions/ownerPermissions';
import { findUserWithRelations } from '#/modules/user/services/find';

type Acting = Pick<UserWithRelations, 'organizationUsers' | 'spaceUsers'> & {
  user: User | null;
  token: TokenWithRelations | null;
};

export const setActingOnPermix = async (
  permix: Permix,
  { user, token }: Pick<Acting, 'user' | 'token'>,
): Promise<void> => {
  await permix.setup([], { replace: true });
  if (token) permix.setActor(actorFromRecordOmittingSensitiveFields(ActorModel.Token, token));
  else if (user) permix.setActor(actorFromRecordOmittingSensitiveFields(ActorModel.User, user));
  permix.setSuperadmin(isSuperadmin(user));
};

export const installPermissionsFor = async (
  permix: Permix,
  { user, token, organizationUsers, spaceUsers }: Acting,
) => {
  await setActingOnPermix(permix, { user, token });

  const usersPermissions = permissionsOfUser(user?.id ?? null, organizationUsers, spaceUsers);
  if (!token) return installPermissions(permix, usersPermissions);
  const owner =
    token.ownerModel === 'User' ? usersPermissions : await fetchPermissionsOfDelegateOwner(token);
  await installPermissions(permix, narrowOwnerPermissionsToDelegate(token, owner));
};

export const fetchPermixForUser = async (userId: string): Promise<Permix | null> => {
  const userWithRelations = await findUserWithRelations(userId);
  if (!userWithRelations) return null;
  const {
    organizationUsers,
    organizations: _,
    spaceUsers,
    spaces: __,
    ...user
  } = userWithRelations;
  const permix = createPermissions();
  await installPermissionsFor(permix, { user, token: null, organizationUsers, spaceUsers });
  return permix;
};
