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
  createSpaceUser,
  createToken,
  createUser,
  storeEntitlements,
} from '@template/db/test';
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { transferSpace } from '#/modules/space/services/transferSpace';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';

const refetchOf = (_id: 'organizationReadManyUsers' | 'spaceReadManySpaceUsers', id: string) => ({
  type: 'channel',
  target: WS_CHANNELS[_id].name(id),
  event: refetchQueryEvent({ _id, path: { id } }),
});
const organizationRefetch = (id: string) => refetchOf('organizationReadManyUsers', id);
const spaceRefetch = (id: string) => refetchOf('spaceReadManySpaceUsers', id);

const createMembership = async (user: User) => {
  const { entity: organizationUser, context } = await createOrganizationUser({}, { user });
  const { entity: spaceUser } = await createSpaceUser({}, { ...context, organizationUser });
  return { organization: context.organization, organizationUser, spaceUser };
};

type Membership = Awaited<ReturnType<typeof createMembership>>;

describe('memberList hook', () => {
  let user: User;
  let here: Membership;
  let elsewhere: Membership;
  let publish: Mock<ReturnType<typeof redisPublisher>['publish']>;

  beforeEach(async () => {
    ({ entity: user } = await createUser());
    here = await createMembership(user);
    elsewhere = await createMembership(user);
    publish = spyOn(redisPublisher(), 'publish');
  });

  afterEach(async () => {
    publish.mockRestore();
    await cleanupTouchedTables(db);
  });

  const publishedRefetches = () =>
    publish.mock.calls
      .map(([, message]) => JSON.parse(String(message)))
      .filter(({ event }) => event?.action === 'refetch');

  const expectRefetches = (expected: ReturnType<typeof refetchOf>[]) => {
    const refetches = publishedRefetches();
    expect(refetches).toHaveLength(expected.length);
    expect(refetches).toEqual(expect.arrayContaining(expected));
  };

  const refetchesOfMembership = (membership: Membership) => [
    organizationRefetch(membership.organization.id),
    spaceRefetch(membership.spaceUser.spaceId),
  ];

  const joinSpaceHere = ({ organizationId, userId }: OrganizationUser) =>
    createSpaceUser({ organizationId, spaceId: here.spaceUser.spaceId, userId });

  const readOwnOrganization = () =>
    entitlementInputFor(
      'db:Organization',
      ['db:Organization', here.organization.id, 'organization'],
      ['read'],
    );

  it('a new organization member refetches the member list of their organization', async () => {
    const { entity: added } = await createOrganizationUser({ role: 'admin' });
    expectRefetches([organizationRefetch(added.organizationId)]);
  });

  it('a new space member refetches the member list of their space', async () => {
    const { entity: added } = await createOrganizationUser({}, { organization: here.organization });
    publish.mockClear();
    await joinSpaceHere(added);
    expectRefetches([spaceRefetch(here.spaceUser.spaceId)]);
  });

  it('an organization role change refetches that organization only', async () => {
    await db.organizationUser.update({
      where: { id: here.organizationUser.id },
      data: { role: 'admin' },
    });
    expectRefetches([organizationRefetch(here.organization.id)]);
  });

  it('a space role change refetches that space only', async () => {
    await db.spaceUser.update({ where: { id: here.spaceUser.id }, data: { role: 'admin' } });
    expectRefetches([spaceRefetch(here.spaceUser.spaceId)]);
  });

  it('leaving a space refetches that space only', async () => {
    await db.spaceUser.update({
      where: { id: here.spaceUser.id },
      data: { deletedAt: new Date() },
    });
    expectRefetches([spaceRefetch(here.spaceUser.spaceId)]);
  });

  it('leaving an organization refetches it and the spaces they lose with it', async () => {
    await db.organizationUser.update({
      where: { id: here.organizationUser.id },
      data: { deletedAt: new Date() },
    });
    expectRefetches(refetchesOfMembership(here));
  });

  it("an organization member's new entitlement refetches that organization only", async () => {
    await storeEntitlements({ model: 'OrganizationUser', row: here.organizationUser }, [
      readOwnOrganization(),
    ]);
    expectRefetches([organizationRefetch(here.organization.id)]);
  });

  it("a space member's new entitlement refetches that space only", async () => {
    await storeEntitlements({ model: 'SpaceUser', row: here.spaceUser }, [readOwnOrganization()]);
    expectRefetches([spaceRefetch(here.spaceUser.spaceId)]);
  });

  it("a token's entitlement refetches nothing", async () => {
    const { entity: token } = await createToken({ ownerModel: 'User' }, { user });
    publish.mockClear();
    await storeEntitlements({ model: 'Token', row: token }, [readOwnOrganization()]);
    expectRefetches([]);
  });

  it("a user's new name refetches every organization and space they belong to", async () => {
    await db.user.update({ where: { id: user.id }, data: { name: 'New Name' } });
    expectRefetches([...refetchesOfMembership(here), ...refetchesOfMembership(elsewhere)]);
  });

  it('a user edited while deleted rows are visible refetches nothing they left', async () => {
    await db.organizationUser.update({
      where: { id: elsewhere.organizationUser.id },
      data: { deletedAt: new Date() },
    });
    publish.mockClear();
    await db.withDeleted(() =>
      db.user.update({ where: { id: user.id }, data: { name: 'New Name' } }),
    );
    expectRefetches(refetchesOfMembership(here));
  });

  it('a transferred space refetches its list though every member stays', async () => {
    await transferSpace({
      spaceId: here.spaceUser.spaceId,
      organizationId: elsewhere.organization.id,
    });
    expectRefetches([spaceRefetch(here.spaceUser.spaceId)]);
  });

  it('a transfer that drops a member refetches the space once', async () => {
    const { entity: dropped } = await createOrganizationUser(
      {},
      { organization: here.organization },
    );
    await joinSpaceHere(dropped);
    publish.mockClear();
    await transferSpace({
      spaceId: here.spaceUser.spaceId,
      organizationId: elsewhere.organization.id,
    });
    const refetch = spaceRefetch(here.spaceUser.spaceId);
    expect(publishedRefetches().filter(({ target }) => target === refetch.target)).toEqual([
      refetch,
    ]);
  });

  it('a sign-in and a save that changes nothing refetch nothing', async () => {
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await db.organizationUser.update({
      where: { id: here.organizationUser.id },
      data: { role: here.organizationUser.role },
    });
    await db.spaceUser.update({
      where: { id: here.spaceUser.id },
      data: { role: here.spaceUser.role },
    });
    expectRefetches([]);
  });

  it('a transaction refetches each list once, and only when it commits', async () => {
    const changeMember = async () => {
      await db.user.update({ where: { id: user.id }, data: { name: 'New Name' } });
      await db.organizationUser.update({
        where: { id: here.organizationUser.id },
        data: { role: 'admin' },
      });
      await db.spaceUser.update({ where: { id: here.spaceUser.id }, data: { role: 'admin' } });
      expectRefetches([]);
    };
    const rolledBack = db.txn(async () => {
      await changeMember();
      throw new Error('changed my mind');
    });
    await expect(rolledBack).rejects.toThrow('changed my mind');
    expectRefetches([]);

    await db.txn(changeMember);
    expectRefetches([...refetchesOfMembership(here), ...refetchesOfMembership(elsewhere)]);
  });
});
