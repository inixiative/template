/**
 * @atlas
 * @kind test
 * @partOf feature:tenancy
 * @uses primitive:appEvents, primitive:websockets
 */
import { afterEach, beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import { db, redisPublisher } from '@template/db';
import type { OrganizationUser, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createToken,
  createUser,
  storeEntitlements,
} from '@template/db/test';
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';

const refetchOf = (organizationId: string) => ({
  type: 'channel',
  target: WS_CHANNELS.organizationReadManyUsers.name(organizationId),
  event: refetchQueryEvent({ _id: 'organizationReadManyUsers', path: { id: organizationId } }),
});

describe('organizationMemberList hook', () => {
  let user: User;
  let member: OrganizationUser;
  let otherMembership: OrganizationUser;
  let publish: Mock<ReturnType<typeof redisPublisher>['publish']>;

  beforeEach(async () => {
    ({ entity: user } = await createUser());
    ({ entity: member } = await createOrganizationUser({}, { user }));
    ({ entity: otherMembership } = await createOrganizationUser({}, { user }));
    publish = spyOn(redisPublisher(), 'publish');
  });

  afterEach(async () => {
    publish.mockRestore();
    await cleanupTouchedTables(db);
  });

  const publishedRefetches = () =>
    publish.mock.calls
      .map(([, message]) => JSON.parse(String(message)))
      .filter(({ event }) => event?.key?._id === 'organizationReadManyUsers');

  const readOwnOrganization = () =>
    entitlementInputFor(
      'db:Organization',
      ['db:Organization', member.organizationId, 'organization'],
      ['read'],
    );

  it('a new member refetches the member list of their organization', async () => {
    const { entity: added } = await createOrganizationUser({ role: 'admin' });
    expect(publishedRefetches()).toEqual([refetchOf(added.organizationId)]);
  });

  it('a role change refetches only the organization it happened in', async () => {
    await db.organizationUser.update({ where: { id: member.id }, data: { role: 'admin' } });
    expect(publishedRefetches()).toEqual([refetchOf(member.organizationId)]);
  });

  it('a removal refetches it', async () => {
    await db.organizationUser.update({
      where: { id: member.id },
      data: { deletedAt: new Date() },
    });
    expect(publishedRefetches()).toEqual([refetchOf(member.organizationId)]);
  });

  it("a member's new entitlement refetches it", async () => {
    await storeEntitlements({ model: 'OrganizationUser', row: member }, [readOwnOrganization()]);
    expect(publishedRefetches()).toEqual([refetchOf(member.organizationId)]);
  });

  it("a token's entitlement refetches nothing", async () => {
    const { entity: token } = await createToken({ ownerModel: 'User' }, { user });
    publish.mockClear();
    await storeEntitlements({ model: 'Token', row: token }, [readOwnOrganization()]);
    expect(publishedRefetches()).toEqual([]);
  });

  it("a user's new name refetches every organization they belong to", async () => {
    await db.user.update({ where: { id: user.id }, data: { name: 'New Name' } });
    const refetches = publishedRefetches();
    expect(refetches).toHaveLength(2);
    expect(refetches).toContainEqual(refetchOf(member.organizationId));
    expect(refetches).toContainEqual(refetchOf(otherMembership.organizationId));
  });

  it('a user edited while deleted rows are visible refetches no organization they left', async () => {
    await db.organizationUser.update({
      where: { id: otherMembership.id },
      data: { deletedAt: new Date() },
    });
    publish.mockClear();
    await db.withDeleted(() =>
      db.user.update({ where: { id: user.id }, data: { name: 'New Name' } }),
    );
    expect(publishedRefetches()).toEqual([refetchOf(member.organizationId)]);
  });

  it('a sign-in and a save that changes nothing refetch nothing', async () => {
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await db.organizationUser.update({ where: { id: member.id }, data: { role: member.role } });
    expect(publishedRefetches()).toEqual([]);
  });

  it('a transaction refetches each organization once, and only when it commits', async () => {
    const changeMember = async () => {
      await db.user.update({ where: { id: user.id }, data: { name: 'New Name' } });
      await db.organizationUser.update({ where: { id: member.id }, data: { role: 'admin' } });
      expect(publishedRefetches()).toEqual([]);
    };
    const rolledBack = db.txn(async () => {
      await changeMember();
      throw new Error('changed my mind');
    });
    await expect(rolledBack).rejects.toThrow('changed my mind');
    expect(publishedRefetches()).toEqual([]);

    await db.txn(changeMember);
    expect(publishedRefetches()).toHaveLength(2);
  });
});
