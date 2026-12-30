import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db, type Prisma } from '@template/db';
import type { Organization, Space, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createArtifact,
  createArtifactPermission,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { app } from '#/app';
import { createUserJwt } from '#tests/utils/createUserJwt';
import { parseSuccessBody } from '#tests/utils/request';

describe('"shared with" artifact lists answer with the artifacts granted to their own owner', () => {
  let organization: Organization;
  let space: Space;
  let grantor: User;
  let provider: Organization;
  let admin: User;
  let spaceMember: User;
  let outsider: User;
  let superadmin: User;
  let paths: Record<'me' | 'organization' | 'space' | 'organizationUser' | 'spaceUser', string>;

  const share = async (
    name: string,
    grantee: Omit<Prisma.ArtifactPermissionUncheckedCreateInput, 'artifactId' | 'role'>,
  ) => {
    const { entity: artifact } = await createArtifact({
      name,
      ownerModel: 'User',
      userId: grantor.id,
    });
    await createArtifactPermission({ ...grantee, artifactId: artifact.id, role: 'viewer' });
    return artifact;
  };

  const shareWithCustomer = async (
    name: string,
    customer: Pick<
      Prisma.CustomerRelationshipUncheckedCreateInput,
      'customerModel' | 'customerUserId' | 'customerOrganizationId' | 'customerSpaceId'
    >,
  ) => {
    const { entity } = await createCustomerRelationship({
      ...customer,
      providerModel: 'Organization',
      providerOrganizationId: provider.id,
    });
    await share(name, {
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationshipId: entity.id,
    });
  };

  const sharedWith = async (caller: User, path: string) => {
    const response = await app.request(`/api/v1${path}/artifacts/shared`, {
      headers: { authorization: (await createUserJwt(caller)).authorization },
    });
    if (!response.ok) return response.status;
    const { data } = await parseSuccessBody<{ name: string }[]>(response);
    return data.map(({ name }) => name).sort();
  };

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    ({ entity: provider } = await createOrganization());
    ({ entity: space } = await createSpace({}, { organization }));
    ({ entity: grantor } = await createUser());
    ({ entity: outsider } = await createUser());
    ({ entity: superadmin } = await createUser({ platformRole: 'superadmin' }));
    admin = (await createOrganizationUser({ role: 'admin' }, { organization })).context.user;
    const seat = await createOrganizationUser({ role: 'member' }, { organization });
    spaceMember = seat.context.user;
    const { entity: spaceUser } = await createSpaceUser(
      { role: 'member' },
      { organization, space, user: spaceMember, organizationUser: seat.entity },
    );
    paths = {
      me: '/me',
      organization: `/organization/${organization.id}`,
      space: `/space/${space.id}`,
      organizationUser: `/organizationUser/${seat.entity.id}`,
      spaceUser: `/spaceUser/${spaceUser.id}`,
    };

    const granteeUserId = spaceMember.id;
    const granteeOrganizationId = organization.id;
    const granteeSpaceId = space.id;
    await share('user', { granteeModel: 'User', granteeUserId });
    const sharedOrgArtifact = await share('organization', {
      granteeModel: 'Organization',
      granteeOrganizationId,
    });
    await createArtifactPermission({
      artifactId: sharedOrgArtifact.id,
      granteeModel: 'User',
      granteeUserId: outsider.id,
      role: 'viewer',
    });
    await share('space', { granteeModel: 'Space', granteeSpaceId });
    await share('organizationUser', {
      granteeModel: 'OrganizationUser',
      granteeOrganizationId,
      granteeUserId,
    });
    await share('spaceUser', {
      granteeModel: 'SpaceUser',
      granteeOrganizationId,
      granteeSpaceId,
      granteeUserId,
    });
    await share('expired', {
      granteeModel: 'Organization',
      granteeOrganizationId,
      expiresAt: new Date(Date.now() - 1000),
    });
    await share('another organization', {
      granteeModel: 'Organization',
      granteeOrganizationId: provider.id,
    });
    await shareWithCustomer('user as customer', {
      customerModel: 'User',
      customerUserId: spaceMember.id,
    });
    await shareWithCustomer('organization as customer', {
      customerModel: 'Organization',
      customerOrganizationId: organization.id,
    });
    await shareWithCustomer('space as customer', {
      customerModel: 'Space',
      customerSpaceId: space.id,
    });
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('a member of all five sees each list, without expired grants or other owners’ grants', async () => {
    expect(await sharedWith(spaceMember, paths.me)).toEqual(['user', 'user as customer']);
    expect(await sharedWith(spaceMember, paths.organization)).toEqual([
      'organization',
      'organization as customer',
    ]);
    expect(await sharedWith(spaceMember, paths.space)).toEqual(['space', 'space as customer']);
    expect(await sharedWith(spaceMember, paths.organizationUser)).toEqual(['organizationUser']);
    expect(await sharedWith(spaceMember, paths.spaceUser)).toEqual(['spaceUser']);
  });

  it('includes only the anchor’s own active artifactPermissions and never another grantee’s', async () => {
    const response = await app.request(`/api/v1${paths.organization}/artifacts/shared`, {
      headers: { authorization: (await createUserJwt(admin)).authorization },
    });
    expect(response.status).toBe(200);
    const { data } =
      await parseSuccessBody<
        {
          name: string;
          artifactPermissions: { granteeModel: string; granteeUserId: string | null }[];
        }[]
      >(response);
    const orgRow = data.find(({ name }) => name === 'organization');
    expect(orgRow?.artifactPermissions).toHaveLength(1);
    expect(orgRow?.artifactPermissions[0]?.granteeModel).toBe('Organization');
    expect(orgRow?.artifactPermissions[0]?.granteeUserId).toBeNull();
  });

  it('a superadmin reading an organization’s shared list sees only artifacts shared with that organization', async () => {
    expect(await sharedWith(superadmin, paths.organization)).toEqual([
      'organization',
      'organization as customer',
    ]);
  });

  it('an organization admin with no space seat reads only the organization’s list', async () => {
    expect(await sharedWith(admin, paths.organization)).toHaveLength(2);
    expect(await sharedWith(admin, paths.space)).toBe(403);
    expect(await sharedWith(admin, paths.organizationUser)).toBe(403);
    expect(await sharedWith(admin, paths.spaceUser)).toBe(403);
  });

  it('an outsider sees only their own personal shares and gets 403 on every tenant list', async () => {
    expect(await sharedWith(outsider, paths.me)).toEqual(['organization']);
    for (const path of [paths.organization, paths.space, paths.organizationUser, paths.spaceUser])
      expect(await sharedWith(outsider, path)).toBe(403);
  });
});
