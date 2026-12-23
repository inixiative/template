import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import type { Sender } from '@template/email/registry/sender';
import { fetchSenderRowThroughLens } from '#/lib/email/fetchSenderRowThroughLens';

type SenderRow = { sender: Sender; row: Record<string, unknown> };

describe('fetchSenderRowThroughLens', () => {
  let senders: Record<
    'User' | 'Organization' | 'Space' | 'OrganizationUser' | 'SpaceUser',
    SenderRow
  >;

  beforeEach(async () => {
    const { entity: otherOrganization } = await createOrganization();
    const { entity: organization } = await createOrganization();
    const { entity: otherSpace } = await createSpace({}, { organization });
    const { entity: space } = await createSpace({}, { organization });
    const { entity: otherUser } = await createUser();
    const { entity: user } = await createUser();
    await createOrganizationUser({}, { user, organization: otherOrganization });
    const { entity: otherOrganizationUser } = await createOrganizationUser(
      {},
      { user: otherUser, organization },
    );
    const { entity: organizationUser } = await createOrganizationUser({}, { user, organization });
    await createSpaceUser({}, { user, organization, space: otherSpace, organizationUser });
    await createSpaceUser(
      {},
      { user: otherUser, organization, space, organizationUser: otherOrganizationUser },
    );
    const { entity: spaceUser } = await createSpaceUser(
      {},
      { user, organization, space, organizationUser },
    );
    const organizationId = organization.id;
    const spaceId = space.id;
    const userId = user.id;
    senders = {
      User: { sender: { type: 'User', userId }, row: user },
      Organization: { sender: { type: 'Organization', organizationId }, row: organization },
      Space: { sender: { type: 'Space', organizationId, spaceId }, row: space },
      OrganizationUser: {
        sender: { type: 'OrganizationUser', organizationId, userId },
        row: organizationUser,
      },
      SpaceUser: {
        sender: { type: 'SpaceUser', organizationId, spaceId, userId },
        row: spaceUser,
      },
    };
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it.each([
    'User',
    'Organization',
    'Space',
    'OrganizationUser',
    'SpaceUser',
  ] as const)('is the sending %s, its columns only', async (type) => {
    const { sender, row } = senders[type];
    expect(await fetchSenderRowThroughLens(sender)).toEqual(row);
  });

  it('is absent for the platform and admin, which no lens describes', async () => {
    expect(await fetchSenderRowThroughLens({ type: 'platform' })).toBeUndefined();
    expect(await fetchSenderRowThroughLens({ type: 'admin' })).toBeUndefined();
  });
});
