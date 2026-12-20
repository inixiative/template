import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db, type EntitlementInput, type EntitlementTarget } from '@template/db';
import type { Organization, Role, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
} from '@template/db/test';
import { app } from '#/app';
import { createUserJwt } from '#tests/utils/createUserJwt';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';
import { grantEntitlements, revokeEntitlements } from '#tests/utils/entitlements';

type Member = { target: EntitlementTarget; user: User };

const requestsAs = (user: User) => ({
  fetch: async (request: Request) => {
    request.headers.set('authorization', (await createUserJwt(user)).authorization);
    return app.fetch(request);
  },
});

const give = async (writer: Member, holder: Member, entitlement: EntitlementInput) =>
  (await grantEntitlements(requestsAs(writer.user), holder.target, [entitlement])).status;

const onMember = (action: string, { target }: Member) =>
  entitlementInputFor('db:OrganizationUser', ['db:OrganizationUser', target.id], [action]);

describe("changing a member's entitlements: who may, and what they may give", () => {
  let organization: Organization;
  let owner: Member;
  let admin: Member;
  let viewer: Member;

  const organizationMember = async (role: Role): Promise<Member> => {
    const { entity, context } = await createOrganizationUser({ role }, { organization });
    return { target: { model: 'OrganizationUser', id: entity.id }, user: context.user };
  };

  const onOrganization = (action: string) =>
    entitlementInputFor('db:Organization', ['db:Organization', organization.id], [action]);

  const onEveryMember = (action: string, role?: Role) =>
    entitlementInputFor(
      'db:OrganizationUser',
      ['db:Organization', organization.id, 'organization'],
      [action],
      role && { field: 'role', operator: 'equals', value: role },
    );

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    owner = await organizationMember('owner');
    admin = await organizationMember('admin');
    viewer = await organizationMember('viewer');
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('a writer who may change a member’s entitlements still gives only what it holds', async () => {
    const other = await organizationMember('viewer');
    expect(await give(owner, viewer, onMember('changeEntitlements', other))).toBe(201);
    expect(await give(viewer, other, onOrganization('read'))).toBe(201);
    expect(await give(viewer, other, onOrganization('manage'))).toBe(403);
  });

  for (const action of ['changeEntitlements', 'delete']) {
    it(`${action} is given on a member the writer holds it on`, async () => {
      expect(await give(owner, viewer, onMember(action, owner))).toBe(201);
      expect(await give(admin, viewer, onMember(action, owner))).toBe(403);
    });

    it(`${action} is given across the organization only over a role the writer holds`, async () => {
      expect(await give(admin, viewer, onEveryMember(action, 'member'))).toBe(201);
      expect(await give(admin, viewer, onEveryMember(action, 'owner'))).toBe(403);
      expect(await give(owner, viewer, onEveryMember(action))).toBe(403);
    });
  }

  it("an admin never removes an owner's entitlements, in an organization or a space", async () => {
    const anyRow = [Bun.randomUUIDv7()];
    const { entity: space } = await createSpace({}, { organization });
    const spaceMember = async (role: Role): Promise<Member> => {
      const { entity, context } = await createOrganizationUser(
        { role: 'member' },
        { organization },
      );
      const { entity: spaceUser } = await createSpaceUser(
        { role },
        { organization, space, user: context.user, organizationUser: entity },
      );
      return { target: { model: 'SpaceUser', id: spaceUser.id }, user: context.user };
    };
    const spaceOwner = await spaceMember('owner');
    const spaceAdmin = await spaceMember('admin');
    const revoke = async (writer: Member, holder: Member) =>
      (await revokeEntitlements(requestsAs(writer.user), holder.target, anyRow)).status;

    expect(await revoke(admin, owner)).toBe(403);
    expect(await revoke(owner, owner)).toBe(404);
    expect(await revoke(spaceAdmin, spaceOwner)).toBe(403);
    expect(await revoke(spaceOwner, spaceOwner)).toBe(404);
  });
});
