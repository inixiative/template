/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildAuthProvider, buildOrganization, buildOrganizationUser } from '@template/db/test';
import type {
  OrganizationReadAuthProviderResponse,
  OrganizationReadManyUsersResponse,
} from '@template/sdk';
import { baseRecordFields } from '@template/ui/test/baseRecordFields';
import { buildActor } from '@template/ui/test/buildActor';
import { buildUserProfile } from '@template/ui/test/buildUserProfile';
import { pick } from 'es-toolkit';

type OrganizationMember = OrganizationReadManyUsersResponse['data'][number];
type OrganizationRole = OrganizationMember['organizationUser']['role'];
type OrganizationAuthProvider =
  OrganizationReadAuthProviderResponse['data']['organization'][number];

export const buildActorInOrganization = async (role: OrganizationRole = 'owner') => {
  const { entity: organization } = await buildOrganization({ name: 'Example organization' });

  const buildOrganizationUserRow = async (userId: string, role: OrganizationRole) => {
    const { entity } = await buildOrganizationUser({ role, userId }, { organization });
    return {
      ...pick(entity.__serialize(), [...baseRecordFields, 'userId', 'organizationId', 'role']),
      targetEntitlements: [],
    };
  };

  const buildOrganizationMember = async (name: string): Promise<OrganizationMember> => {
    const user = await buildUserProfile(name);
    return { ...user, organizationUser: await buildOrganizationUserRow(user.id, 'member') };
  };

  const buildOrganizationAuthProvider = async (
    name: string,
    provider: string,
  ): Promise<OrganizationAuthProvider> => {
    const { entity } = await buildAuthProvider({ name, provider }, { organization });
    return pick(entity.__serialize(), [
      ...baseRecordFields,
      'name',
      'type',
      'provider',
      'enabled',
      'organizationId',
      'config',
    ]);
  };

  const { me } = await buildActor();
  me.organizations = [pick(organization.__serialize(), [...baseRecordFields, 'name', 'slug'])];
  me.organizationUsers = [await buildOrganizationUserRow(me.id, role)];
  return {
    organizationId: organization.id,
    me,
    buildOrganizationMember,
    buildOrganizationAuthProvider,
  };
};
