import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { EntitlementInput } from '@template/db';
import { db } from '@template/db';
import type {
  Integration,
  Organization,
  OrganizationUser,
  Role,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { integrationRouter } from '#/modules/integration';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { tokenRouter } from '#/modules/token';
import { createTestApp } from '#tests/createTestApp';
import { createTokenProbeApp } from '#tests/utils/createTokenProbeApp';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';
import { heldEntitlements } from '#tests/utils/entitlements';
import { del, patch, post } from '#tests/utils/request';

type Permissions = { role?: Role | null; full?: boolean; entitlements?: EntitlementInput[] | null };

const { call: asToken, holds } = createTokenProbeApp((hono) => {
  hono.route('/api/v1/me', meRouter);
  hono.route('/api/v1/organization', organizationRouter);
  hono.route('/api/v1/token', tokenRouter);
});

const userApp = (user: User, organizationUsers: OrganizationUser[], spaceUsers: SpaceUser[] = []) =>
  createTestApp({
    mockUser: user,
    mockOrganizationUsers: organizationUsers,
    mockSpaceUsers: spaceUsers,
    mount: [
      (hono) => {
        hono.route('/api/v1/integration', integrationRouter);
        hono.route('/api/v1/organization', organizationRouter);
        hono.route('/api/v1/organizationUser', organizationUserRouter);
        hono.route('/api/v1/me', meRouter);
        hono.route('/api/v1/token', tokenRouter);
      },
    ],
  });

type Minted = { status: number; key?: string; id?: string };

const mint = async (
  user: User,
  organizationUsers: OrganizationUser[],
  path: string,
  permissions: Permissions,
): Promise<Minted> => {
  const response = await userApp(user, organizationUsers).fetch(
    post(path, { name: 'k', ...permissions }),
  );
  if (response.status !== 201) return { status: response.status };
  const { data } = (await response.json()) as { data: { key: string; id: string } };
  return { status: 201, key: data.key, id: data.id };
};

describe('a delegate holds its permissions, and no more than whoever grants it (Aron, 2026-10-25)', () => {
  let organization: Organization;
  let otherOrganization: Organization;
  let space: Space;
  let otherSpace: Space;

  const asMember = async (role: Role, org = organization) => {
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      { role },
      { user, organization: org },
    );
    return { user, organizationUser };
  };

  const memberIntegration = async (organizationUser: OrganizationUser, permissions: Permissions) =>
    (
      await createIntegration({
        ownerModel: 'OrganizationUser',
        organizationId: organizationUser.organizationId,
        userId: organizationUser.userId,
        role: permissions.role ?? null,
        full: permissions.full ?? false,
        entitlements: permissions.entitlements ?? undefined,
      })
    ).entity;

  const mintOn = (
    integration: Integration,
    user: User,
    organizationUsers: OrganizationUser[],
    permissions: Permissions,
  ) => mint(user, organizationUsers, `/api/v1/integration/${integration.id}/tokens`, permissions);

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    ({ entity: otherOrganization } = await createOrganization());
    ({ entity: space } = await createSpace({}, { organization }));
    ({ entity: otherSpace } = await createSpace({}, { organization }));
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('a token holds only its permissions', () => {
    it('an integration entitled to two spaces mints a token entitled to one', async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, {
        entitlements: [
          entitlementInputFor('db:Space', ['db:Space', space.id], ['read', 'operate', 'manage']),
          entitlementInputFor(
            'db:Space',
            ['db:Space', otherSpace.id],
            ['read', 'operate', 'manage'],
          ),
        ],
      });
      const { key } = await mintOn(integration, user, [organizationUser], {
        entitlements: [
          entitlementInputFor('db:Space', ['db:Space', space.id], ['read', 'operate', 'manage']),
        ],
      });
      expect(await holds(key!, 'space', space.id, 'manage')).toBe(true);
      expect(await holds(key!, 'space', otherSpace.id, 'read')).toBe(false);
    });

    it('a full token holds everything its integration holds', async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, {
        entitlements: [
          entitlementInputFor('db:Space', ['db:Space', space.id], ['read']),
          entitlementInputFor('db:Space', ['db:Space', otherSpace.id], ['read']),
        ],
      });
      const { key } = await mintOn(integration, user, [organizationUser], { full: true });
      expect(await holds(key!, 'space', space.id, 'read')).toBe(true);
      expect(await holds(key!, 'space', otherSpace.id, 'read')).toBe(true);
      expect(await holds(key!, 'organization', organization.id, 'read')).toBe(false);
    });

    it('a full integration passes its member through, capped by the member', async () => {
      const { user, organizationUser } = await asMember('member');
      const integration = await memberIntegration(organizationUser, { full: true });
      const { key } = await mintOn(integration, user, [organizationUser], { full: true });
      expect(await holds(key!, 'organization', organization.id, 'operate')).toBe(true);
      expect(await holds(key!, 'organization', organization.id, 'manage')).toBe(false);
      expect(await holds(key!, 'organization', otherOrganization.id, 'read')).toBe(false);
    });

    it('a token that is not full, with no role and no entitlements, is minted and holds nothing', async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, { role: 'owner' });
      for (const permissions of [{}, { entitlements: [] }]) {
        const { status, key } = await mintOn(integration, user, [organizationUser], permissions);
        expect(status).toBe(201);
        for (const action of ['read', 'operate', 'manage', 'own'])
          expect(await holds(key!, 'organization', organization.id, action)).toBe(false);
        expect(await holds(key!, 'integration', integration.id, 'read')).toBe(false);
      }
    });

    it('an entitlement from a record that does not exist is malformed, not forbidden', async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, { role: 'owner' });
      const nowhere = entitlementInputFor(
        'db:Space',
        ['db:Space', '01a17393-0000-7000-8000-000000000000'],
        ['read'],
      );
      expect(
        (await mintOn(integration, user, [organizationUser], { entitlements: [nowhere] })).status,
      ).toBe(422);
    });

    it('full takes no role and no entitlements beside it', async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, { role: 'owner' });
      const minted = await mintOn(integration, user, [organizationUser], {
        full: true,
        role: 'member',
      });
      expect(minted.status).toBe(201);
      expect(await db.token.findUniqueOrThrow({ where: { id: minted.id } })).toMatchObject({
        full: true,
        role: null,
      });
      expect(await heldEntitlements({ model: 'Token', id: minted.id! })).toEqual([]);
    });
  });

  describe('full only means something on a delegation chain', () => {
    it("an organization's own token cannot be full", async () => {
      const { user, organizationUser } = await asMember('owner');
      const minted = await mint(
        user,
        [organizationUser],
        `/api/v1/organization/${organization.id}/tokens`,
        {
          full: true,
        },
      );
      expect(minted.status).toBe(403);
    });

    it("an organization's integration cannot be full", async () => {
      const { user, organizationUser } = await asMember('owner');
      const { entity: integration } = await createIntegration({
        ownerModel: 'Organization',
        organizationId: organization.id,
      });
      const response = await userApp(user, [organizationUser]).fetch(
        patch(`/api/v1/integration/${integration.id}`, { full: true }),
      );
      expect(response.status).toBe(403);
    });
  });

  describe('a token is your permissions or less', () => {
    it('an admin mints an admin organization token, not an owner one', async () => {
      const { user, organizationUser } = await asMember('admin');
      const path = `/api/v1/organization/${organization.id}/tokens`;
      expect((await mint(user, [organizationUser], path, { role: 'admin' })).status).toBe(201);
      expect((await mint(user, [organizationUser], path, { role: 'owner' })).status).toBe(403);
    });

    it("an admin cannot mint an owner's token on an owner-role member's integration", async () => {
      const { user: owner, organizationUser: ownerMember } = await asMember('owner');
      const integration = await memberIntegration(ownerMember, { role: 'owner' });
      const { user: admin, organizationUser: adminMember } = await asMember('admin');
      expect((await mintOn(integration, admin, [adminMember], { role: 'owner' })).status).toBe(403);
      expect((await mintOn(integration, admin, [adminMember], { full: true })).status).toBe(403);
      expect((await mintOn(integration, owner, [ownerMember], { role: 'owner' })).status).toBe(201);
    });

    it('a user with an owner-role member and a viewer-role member mints a member token', async () => {
      const { user, organizationUser } = await asMember('owner');
      const { entity: viewerMember } = await createOrganizationUser(
        { role: 'viewer' },
        { user, organization: otherOrganization },
      );
      const minted = await mint(user, [organizationUser, viewerMember], '/api/v1/me/tokens', {
        role: 'member',
      });
      expect(minted.status).toBe(201);
      expect(await holds(minted.key!, 'organization', organization.id, 'operate')).toBe(true);
      expect(await holds(minted.key!, 'organization', otherOrganization.id, 'read')).toBe(true);
      expect(await holds(minted.key!, 'organization', otherOrganization.id, 'operate')).toBe(false);
    });
  });

  describe("a user's integration: a role means what it means for the user's own token", () => {
    const userIntegration = async (user: User, permissions: Permissions) =>
      (
        await createIntegration({
          ownerModel: 'User',
          userId: user.id,
          role: permissions.role ?? null,
          full: permissions.full ?? false,
          entitlements: permissions.entitlements ?? undefined,
        })
      ).entity;

    it('a member role reaches every organization the user sits in, capped by the member', async () => {
      const { user, organizationUser } = await asMember('member');
      const integration = await userIntegration(user, { role: 'member' });
      const { key } = await mintOn(integration, user, [organizationUser], { role: 'member' });
      expect(await holds(key!, 'organization', organization.id, 'operate')).toBe(true);
      expect(await holds(key!, 'organization', organization.id, 'manage')).toBe(false);
    });

    it("full all the way down reaches each of the user's organizations at its member", async () => {
      const { user, organizationUser } = await asMember('owner');
      const { entity: viewerMember } = await createOrganizationUser(
        { role: 'viewer' },
        { user, organization: otherOrganization },
      );
      const integration = await userIntegration(user, { full: true });
      const { key } = await mintOn(integration, user, [organizationUser, viewerMember], {
        full: true,
      });
      expect(await holds(key!, 'organization', organization.id, 'own')).toBe(true);
      expect(await holds(key!, 'organization', otherOrganization.id, 'read')).toBe(true);
      expect(await holds(key!, 'organization', otherOrganization.id, 'operate')).toBe(false);
    });

    it("only the user's own things: no role, one entry from the user", async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await userIntegration(user, {
        entitlements: [entitlementInputFor('db:User', ['db:User', user.id], ['read', 'operate'])],
      });
      const { key } = await mintOn(integration, user, [organizationUser], { full: true });
      expect(await holds(key!, 'user', user.id, 'read')).toBe(true);
      expect(await holds(key!, 'organization', organization.id, 'read')).toBe(false);
    });
  });

  describe("an integration's token", () => {
    it("carries its integration's tenancy, is not a user, and acts within its permissions", async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, { role: 'owner' });
      const { key, id } = await mintOn(integration, user, [organizationUser], { role: 'member' });
      const stored = await db.token.findUniqueOrThrow({ where: { id: id! } });
      expect(stored).toMatchObject({
        ownerModel: 'Integration',
        integrationId: integration.id,
        organizationId: organization.id,
        userId: user.id,
        spaceId: null,
      });
      expect((await asToken(key!, 'GET', '/api/v1/me')).status).toBe(401);
      expect(
        (await asToken(key!, 'GET', `/api/v1/organization/${organization.id}/protected`)).status,
      ).toBe(200);
    });

    it("its user and the organization's owner revoke its tokens; an admin or another member does not (R83)", async () => {
      const { user, organizationUser } = await asMember('owner');
      const integration = await memberIntegration(organizationUser, { full: true });
      const member = await mintOn(integration, user, [organizationUser], { role: 'member' });
      const full = await mintOn(integration, user, [organizationUser], { full: true });
      const mine = await mintOn(integration, user, [organizationUser], { role: 'viewer' });
      const { user: admin, organizationUser: adminMember } = await asMember('admin');
      const revoke = (by: User, organizationUsers: OrganizationUser[], id: string) =>
        userApp(by, organizationUsers).fetch(del(`/api/v1/token/${id}`));
      const { user: other, organizationUser: otherMember } = await asMember('member');
      expect((await revoke(other, [otherMember], member.id!)).status).toBe(403);
      expect((await revoke(admin, [adminMember], member.id!)).status).toBe(403);
      const { user: orgOwner, organizationUser: ownerMember } = await asMember('owner');
      expect((await revoke(orgOwner, [ownerMember], full.id!)).status).toBe(204);
      expect((await revoke(user, [organizationUser], mine.id!)).status).toBe(204);
    });
  });

  it('a member token inherits its member entitlements capped at its role; a full token on your member row is the member, a full user token is the user', async () => {
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      {
        role: 'member',
        entitlements: [
          entitlementInputFor('db:Organization', ['db:Organization', organization.id], ['manage']),
        ],
      },
      { user, organization },
    );
    const plain = await mint(
      user,
      [organizationUser],
      `/api/v1/organizationUser/${organizationUser.id}/tokens`,
      {
        role: 'member',
      },
    );
    expect(plain.status).toBe(201);
    expect(await holds(plain.key!, 'organization', organization.id, 'operate')).toBe(true);
    expect(await holds(plain.key!, 'organization', organization.id, 'manage')).toBe(false);
    const onRow = await mint(
      user,
      [organizationUser],
      `/api/v1/organizationUser/${organizationUser.id}/tokens`,
      {
        full: true,
      },
    );
    expect(onRow.status).toBe(201);
    expect(await holds(onRow.key!, 'organization', organization.id, 'manage')).toBe(true);
    const whole = await mint(user, [organizationUser], '/api/v1/me/tokens', { full: true });
    expect(whole.status).toBe(201);
    expect(await holds(whole.key!, 'organization', organization.id, 'manage')).toBe(true);
  });

  describe('setting full takes delegateFull on the direct owner, for tokens and integrations alike (Aron, 2026-10-30)', () => {
    type Mint = {
      name: string;
      memberRole: Role;
      integration: Permissions;
      token: Permissions;
      status: number;
      holds?: string;
      lacks?: string;
    };

    const mints: Mint[] = [
      {
        name: 'full token, full integration, owner member',
        memberRole: 'owner',
        integration: { full: true },
        token: { full: true },
        status: 201,
        holds: 'own',
      },
      {
        name: 'full token, viewer integration',
        memberRole: 'member',
        integration: { role: 'viewer' },
        token: { full: true },
        status: 201,
        holds: 'read',
        lacks: 'operate',
      },
      {
        name: 'admin token, full integration, admin member',
        memberRole: 'admin',
        integration: { full: true },
        token: { role: 'admin' },
        status: 201,
        holds: 'manage',
        lacks: 'own',
      },
      {
        name: 'owner token, full integration, admin member: capped at the member (R91)',
        memberRole: 'admin',
        integration: { full: true },
        token: { role: 'owner' },
        status: 201,
        holds: 'manage',
        lacks: 'own',
      },
      {
        name: 'admin token, full integration, member member: capped at the member (R91)',
        memberRole: 'member',
        integration: { full: true },
        token: { role: 'admin' },
        status: 201,
        holds: 'operate',
        lacks: 'manage',
      },
      {
        name: 'admin token, viewer integration, owner member',
        memberRole: 'owner',
        integration: { role: 'viewer' },
        token: { role: 'admin' },
        status: 201,
        holds: 'read',
        lacks: 'operate',
      },
    ];

    for (const row of mints)
      it(`its user mints a token on their member's integration: ${row.name}`, async () => {
        const { user, organizationUser } = await asMember(row.memberRole);
        const integration = await memberIntegration(organizationUser, row.integration);
        const minted = await mintOn(integration, user, [organizationUser], row.token);
        expect(minted.status).toBe(row.status);
        if (row.holds)
          expect(await holds(minted.key!, 'organization', organization.id, row.holds)).toBe(true);
        if (row.lacks)
          expect(await holds(minted.key!, 'organization', organization.id, row.lacks)).toBe(false);
      });

    it("an owner of the organization cannot mint a full token on another member's full integration", async () => {
      const { organizationUser } = await asMember('member');
      const integration = await memberIntegration(organizationUser, { full: true });
      const { user: owner, organizationUser: ownerMember } = await asMember('owner');
      expect((await mintOn(integration, owner, [ownerMember], { full: true })).status).toBe(403);
    });

    it("an organization's integration's token is full only from its owner; an admin mints a role token (Aron, 2026-10-30)", async () => {
      const { entity: integration } = await createIntegration({
        ownerModel: 'Organization',
        organizationId: organization.id,
        role: 'admin',
      });
      const { user: admin, organizationUser: adminMember } = await asMember('admin');
      expect((await mintOn(integration, admin, [adminMember], { full: true })).status).toBe(403);
      expect((await mintOn(integration, admin, [adminMember], { role: 'admin' })).status).toBe(201);
      const { user: owner, organizationUser: ownerMember } = await asMember('owner');
      expect((await mintOn(integration, owner, [ownerMember], { full: true })).status).toBe(201);
    });

    type Write = {
      name: string;
      memberRole: Role;
      before: Permissions;
      after: Permissions;
      status: number;
    };

    const writes: Write[] = [
      {
        name: 'an owner member makes it full',
        memberRole: 'owner',
        before: { role: 'viewer' },
        after: { full: true, role: null },
        status: 200,
      },
      {
        name: 'an admin member makes it full',
        memberRole: 'admin',
        before: { role: 'viewer' },
        after: { full: true, role: null },
        status: 200,
      },
      {
        name: 'an owner member takes full away',
        memberRole: 'owner',
        before: { full: true },
        after: { full: false, role: 'member' },
        status: 200,
      },
      {
        name: 'an admin member takes full away',
        memberRole: 'admin',
        before: { full: true },
        after: { full: false, role: 'member' },
        status: 200,
      },
      {
        name: 'a member member makes it full',
        memberRole: 'member',
        before: { role: 'viewer' },
        after: { full: true, role: null },
        status: 200,
      },
    ];

    for (const row of writes)
      it(`its user writes their member's integration: ${row.name}`, async () => {
        const { user, organizationUser } = await asMember(row.memberRole);
        const integration = await memberIntegration(organizationUser, row.before);
        const response = await userApp(user, [organizationUser]).fetch(
          patch(`/api/v1/integration/${integration.id}`, row.after),
        );
        expect(response.status).toBe(row.status);
      });

    it("its user makes their own user's integration full", async () => {
      const { user, organizationUser } = await asMember('member');
      const { entity: integration } = await createIntegration({
        ownerModel: 'User',
        userId: user.id,
        role: 'viewer',
      });
      const response = await userApp(user, [organizationUser]).fetch(
        patch(`/api/v1/integration/${integration.id}`, { full: true, role: null }),
      );
      expect(response.status).toBe(200);
    });

    for (const spaceRole of ['owner', 'admin'] as const)
      it(`its user makes their space member's integration full as a space ${spaceRole}`, async () => {
        const { user, organizationUser } = await asMember('member');
        const { entity: spaceUser } = await createSpaceUser(
          { role: spaceRole },
          { user, organization, organizationUser, space },
        );
        const { entity: integration } = await createIntegration({
          ownerModel: 'SpaceUser',
          organizationId: organization.id,
          spaceId: space.id,
          userId: user.id,
          role: 'viewer',
        });
        const response = await userApp(user, [organizationUser], [spaceUser]).fetch(
          patch(`/api/v1/integration/${integration.id}`, { full: true, role: null }),
        );
        expect(response.status).toBe(200);
      });

    it('a user creates a full integration of their own', async () => {
      const { user, organizationUser } = await asMember('member');
      const response = await userApp(user, [organizationUser]).fetch(
        post('/api/v1/me/integrations', { name: 'i', full: true }),
      );
      expect(response.status).toBe(201);
    });
  });

  describe("a member's integration is created on the member row (Aron, 2026-10-26)", () => {
    const create = (
      user: User,
      organizationUsers: OrganizationUser[],
      row: OrganizationUser,
      body: object,
    ) =>
      userApp(user, organizationUsers).fetch(
        post(`/api/v1/organizationUser/${row.id}/integrations`, { name: 'i', ...body }),
      );

    it('an integration that is not full, with no role and no entitlements, is created and holds nothing', async () => {
      const { user, organizationUser } = await asMember('member');
      for (const permissions of [{ name: 'empty' }, { name: 'emptyList', entitlements: [] }]) {
        const response = await create(user, [organizationUser], organizationUser, permissions);
        expect(response.status).toBe(201);
        const { data: integration } = (await response.json()) as { data: Integration };
        const { status, key } = await mintOn(integration, user, [organizationUser], { full: true });
        expect(status).toBe(201);
        for (const action of ['read', 'operate', 'manage', 'own'])
          expect(await holds(key!, 'organization', organization.id, action)).toBe(false);
        expect(await holds(key!, 'integration', integration.id, 'read')).toBe(false);
      }
    });

    it('its user creates one at or below their role as a member, owned by the member row; a viewer does not (Aron, 2026-10-29)', async () => {
      const plain = await asMember('viewer');
      expect(
        (
          await create(plain.user, [plain.organizationUser], plain.organizationUser, {
            role: 'viewer',
          })
        ).status,
      ).toBe(403);
      const { user, organizationUser } = await asMember('member');
      const response = await create(user, [organizationUser], organizationUser, { role: 'member' });
      expect(response.status).toBe(201);
      const { data } = (await response.json()) as { data: Integration };
      expect(data).toMatchObject({
        ownerModel: 'OrganizationUser',
        organizationId: organization.id,
        userId: user.id,
      });
    });

    it('its user gives it any role: the chain ends at them (R91)', async () => {
      const { user, organizationUser } = await asMember('member');
      expect(
        (await create(user, [organizationUser], organizationUser, { role: 'owner' })).status,
      ).toBe(201);
    });

    it("the organization's owner deletes a member's integration; an admin or another member does not (R82, R83)", async () => {
      const { organizationUser } = await asMember('member');
      const integration = await memberIntegration(organizationUser, { role: 'viewer' });
      const remove = (user: User, organizationUsers: OrganizationUser[]) =>
        userApp(user, organizationUsers).fetch(del(`/api/v1/integration/${integration.id}`));
      const { user: other, organizationUser: otherMember } = await asMember('member');
      expect((await remove(other, [otherMember])).status).toBe(403);
      const { user: admin, organizationUser: adminMember } = await asMember('admin');
      expect((await remove(admin, [adminMember])).status).toBe(403);
      const { user: owner, organizationUser: ownerMember } = await asMember('owner');
      expect((await remove(owner, [ownerMember])).status).toBe(204);
    });

    it("an owner of the organization cannot create one on another member's row", async () => {
      const { organizationUser } = await asMember('member');
      const { user: owner, organizationUser: ownerMember } = await asMember('owner');
      expect(
        (await create(owner, [ownerMember], organizationUser, { role: 'viewer' })).status,
      ).toBe(403);
    });
  });
});
