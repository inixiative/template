import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { fetchSenderRowThroughLens } from '#/lib/email/fetchSenderRowThroughLens';

describe('fetchSenderRowThroughLens', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it("is the sender's own row, its columns only", async () => {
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

    for (const { sender, row } of [
      { sender: { type: 'User', userId }, row: user },
      { sender: { type: 'Organization', organizationId }, row: organization },
      { sender: { type: 'Space', organizationId, spaceId }, row: space },
      { sender: { type: 'OrganizationUser', organizationId, userId }, row: organizationUser },
      { sender: { type: 'SpaceUser', organizationId, spaceId, userId }, row: spaceUser },
    ] as const)
      expect<unknown>(await fetchSenderRowThroughLens(sender)).toEqual(row);
  });

  it('is absent for the platform and admin, which no lens describes', async () => {
    expect(await fetchSenderRowThroughLens({ type: 'platform' })).toBeUndefined();
    expect(await fetchSenderRowThroughLens({ type: 'admin' })).toBeUndefined();
  });
});
