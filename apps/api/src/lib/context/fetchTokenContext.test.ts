import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { cacheKey, db, redisClient } from '@template/db';
import { cleanupTouchedTables, createOrganizationUser } from '@template/db/test';
import { fetchTokenContext } from '#/lib/context/fetchTokenContext';
import { fetchUserWithRelations } from '#/lib/context/fetchUserWithRelations';
import { createKeyedToken } from '#tests/utils/createKeyedToken';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const createUserToken = async () => {
  const { context } = await createOrganizationUser({ role: 'owner' });
  const { user } = context;
  const { entity: token } = await createKeyedToken({ ownerModel: 'User', role: 'owner' }, { user });
  return { user, keyHash: token.keyHash };
};

describe('fetchTokenContext for a user token', () => {
  it('reads the cached user once', async () => {
    const { user, keyHash } = await createUserToken();
    await fetchTokenContext(keyHash);

    const redis = redisClient();
    const reads = [spyOn(redis, 'get'), spyOn(redis, 'mget')];
    try {
      await fetchTokenContext(keyHash);
      const keysRead = reads.flatMap((read) => read.mock.calls.flat(2));
      expect(keysRead.filter((key) => key === cacheKey('user', user.id))).toHaveLength(1);
    } finally {
      for (const read of reads) read.mockRestore();
    }
  });

  it('gives the same user and relations a JWT sign-in loads', async () => {
    const { user, keyHash } = await createUserToken();

    const signIn = await fetchTokenContext(keyHash);

    expect(signIn?.context.user?.organizations).toHaveLength(1);
    expect(signIn?.context.user).toEqual(await fetchUserWithRelations(user.id));
  });
});
