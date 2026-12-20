import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db, type EntitlementInput } from '@template/db';
import type { Organization, OrganizationUser, Role } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
} from '@template/db/test';
import { toEntitlementInput } from '@template/permissions';
import { app } from '#/app';
import { createUserJwt } from '#tests/utils/createUserJwt';

type Seat = { member: OrganizationUser; authorization: string };

describe("changing a member's entitlements: who may, and what they may give", () => {
  let organization: Organization;
  let owner: Seat;
  let admin: Seat;
  let viewer: Seat;

  const seat = async (role: Role): Promise<Seat> => {
    const { entity, context } = await createOrganizationUser({ role }, { organization });
    return { member: entity, authorization: (await createUserJwt(context.user)).authorization };
  };

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    owner = await seat('owner');
    admin = await seat('admin');
    viewer = await seat('viewer');
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const give = async (writer: Seat, holder: Seat, entitlement: EntitlementInput) =>
    (
      await app.request(`/api/v1/organizationUser/${holder.member.id}/entitlements`, {
        method: 'POST',
        headers: { authorization: writer.authorization, 'content-type': 'application/json' },
        body: JSON.stringify([entitlement]),
      })
    ).status;

  const onOrganization = (action: string) =>
    toEntitlementInput({
      resource: 'db:Organization',
      anchor: { resource: 'db:Organization', id: organization.id },
      actions: { [action]: true },
    });

  const onMember = (action: string, { member }: Seat) =>
    toEntitlementInput({
      resource: 'db:OrganizationUser',
      anchor: { resource: 'db:OrganizationUser', id: member.id },
      actions: { [action]: true },
    });

  const onEveryMember = (action: string) =>
    toEntitlementInput({
      resource: 'db:OrganizationUser',
      anchor: { resource: 'db:Organization', id: organization.id, path: 'organization' },
      actions: { [action]: true },
    });

  it("an admin changes a viewer's entitlements, never an owner's", async () => {
    expect(await give(admin, viewer, onOrganization('read'))).toBe(201);
    expect(await give(admin, owner, onOrganization('read'))).toBe(403);
  });

  it('a writer who may change the member still gives only what it holds', async () => {
    const other = await seat('viewer');
    expect(await give(owner, viewer, onMember('changeEntitlements', other))).toBe(201);
    expect(await give(viewer, other, onOrganization('read'))).toBe(201);
    expect(await give(viewer, other, onOrganization('manage'))).toBe(403);
  });

  for (const action of ['changeEntitlements', 'delete'])
    it(`${action} is given on a member the giver holds it on, never on every member`, async () => {
      expect(await give(owner, viewer, onMember(action, owner))).toBe(201);
      expect(await give(admin, viewer, onMember(action, owner))).toBe(403);
      expect(await give(owner, viewer, onEveryMember(action))).toBe(403);
      expect(await give(admin, viewer, onEveryMember(action))).toBe(403);
    });
});
