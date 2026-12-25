import { beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db/client';
import { cacheKey } from '@template/db/redis/cache/cacheKey';
import { fetchManyThroughCache } from '@template/db/redis/cache/fetchManyThroughCache';
import { fetchThroughCache } from '@template/db/redis/cache/fetchThroughCache';
import { markCacheWritten } from '@template/db/redis/cache/transactionOverlay/markCacheWritten';
import { upsertCache } from '@template/db/redis/cache/upsertCache';
import { redisClient } from '@template/db/redis/client';
import superjson from 'superjson';

describe('Redis hits in a transaction', () => {
  const a = cacheKey('transactionTest', 'a');
  const b = cacheKey('transactionTest', 'b');

  beforeEach(async () => {
    await redisClient().flushall();
  });

  it('reads a warm key once, returns independent copies and never republishes the hit', async () => {
    const redis = redisClient();
    await upsertCache(a, { version: 1 });
    const read = () => fetchThroughCache(a, async () => ({ version: 0 }));
    const reads = spyOn(redis, 'get');
    const publishes = spyOn(redis, 'eval');
    try {
      await db.txn(async () => {
        const first = await read();
        first.version = 99;
        await redis.set(a, superjson.stringify({ version: 2 }));
        expect(await db.txn(read)).toEqual({ version: 1 });
      });
      expect(reads.mock.calls.filter(([key]) => key === a)).toHaveLength(1);
      expect(publishes).not.toHaveBeenCalled();
    } finally {
      reads.mockRestore();
      publishes.mockRestore();
    }
    expect(await db.txn(read)).toEqual({ version: 2 });
  });

  it('shares single and batch hits, including null, until a local write invalidates its key', async () => {
    await upsertCache(a, 'first');
    await upsertCache(b, null);
    const read = (key: string) => fetchThroughCache(key, async () => 'local');
    const batch = () => fetchManyThroughCache<string>([a, b], async () => new Map());
    await db.txn(async () => {
      expect(await read(a)).toBe('first');
      await redisClient().del(a);
      expect(await batch()).toEqual(['first', null]);
      await redisClient().set(b, superjson.stringify('external'));
      expect(await read(b)).toBeNull();
      await markCacheWritten([a]);
      expect(await read(a)).toBe('local');
      expect(await batch()).toEqual(['local', null]);
    });
    expect(await batch()).toEqual(['local', 'external']);
  });

  it('forgets warm batch hits on rollback and never restores an externally cleared key', async () => {
    await upsertCache(a, 'old');
    const batch = () =>
      fetchManyThroughCache<string>([a, b], async () => new Map([[b, 'computed']]));
    await expect(
      db.txn(async () => {
        expect(await batch()).toEqual(['old', 'computed']);
        await redisClient().del(a);
        expect(await batch()).toEqual(['old', 'computed']);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(await redisClient().mget(a, b)).toEqual([null, null]);
    expect(await db.txn(batch)).toEqual([null, 'computed']);
  });
});
