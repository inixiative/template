/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import {
  buildAuthProvider,
  buildOrganization,
  buildOrganizationUser,
  buildSpace,
  buildSpaceUser,
  buildUser,
} from '@template/db/test';
import type {
  MeReadResponse,
  OrganizationReadAuthProviderResponse,
  OrganizationReadManyUsersResponse,
} from '@template/sdk';
import { pick } from 'es-toolkit';

type Member = OrganizationReadManyUsersResponse['data'][number];
type Role = Member['organizationUser']['role'];
type Provider = OrganizationReadAuthProviderResponse['data']['organization'][number];
const common = ['id', 'createdAt', 'updatedAt', 'deletedAt'] as const;

const profile = async (name: string) => {
  const { entity } = await buildUser({
    name,
    image: null,
    twoFactorEnabled: false,
  });
  return pick(entity.__serialize(), [
    ...common,
    'name',
    'email',
    'displayName',
    'image',
    'emailVerified',
    'platformRole',
    'lastLoginAt',
    'twoFactorEnabled',
  ] as const);
};

export const buildUserScenario = async () => {
  const me: MeReadResponse['data'] = {
    ...(await profile('Current actor')),
    organizations: [],
    organizationUsers: [],
    spaceUsers: [],
    spaces: [],
    twoFactorAction: null,
  };
  return { me };
};

export const buildOrganizationScenario = async (role: Role = 'owner') => {
  const { entity: organization } = await buildOrganization({ name: 'Example organization' });
  const membership = async (userId: string, role: Role) => {
    const { entity } = await buildOrganizationUser({ role, userId }, { organization });
    return {
      ...pick(entity.__serialize(), [...common, 'userId', 'organizationId', 'role'] as const),
      targetEntitlements: [],
    };
  };
  const member = async ({ name }: { name: string }): Promise<Member> => {
    const user = await profile(name);
    return {
      ...user,
      organizationUser: await membership(user.id, 'member'),
    };
  };
  const provider = async (name: string, provider: string): Promise<Provider> => {
    const { entity } = await buildAuthProvider({ name, provider }, { organization });
    return pick(entity.__serialize(), [
      ...common,
      'name',
      'type',
      'provider',
      'enabled',
      'organizationId',
      'config',
    ] as const);
  };
  const { me } = await buildUserScenario();
  me.organizations = [pick(organization.__serialize(), [...common, 'name', 'slug'] as const)];
  me.organizationUsers = [await membership(me.id, role)];
  return { organizationId: organization.id, me, member, provider };
};

export const buildSpaceScenario = async (roles: { organization?: Role; space?: Role }) => {
  const { organizationId, me } = await buildOrganizationScenario(roles.organization ?? 'viewer');
  const { entity: space } = await buildSpace({
    organizationId,
    logoUrl: null,
    primaryColor: null,
  });
  me.spaces = [
    pick(space.__serialize(), [
      ...common,
      'name',
      'slug',
      'organizationId',
      'logoUrl',
      'primaryColor',
    ] as const),
  ];
  if (roles.space) {
    const { entity } = await buildSpaceUser({
      role: roles.space,
      organizationId,
      spaceId: space.id,
      userId: me.id,
    });
    me.spaceUsers = [
      {
        ...pick(entity.__serialize(), [
          ...common,
          'userId',
          'organizationId',
          'spaceId',
          'role',
        ] as const),
        targetEntitlements: [],
      },
    ];
  }
  return { me, organizationId, spaceId: space.id };
};
