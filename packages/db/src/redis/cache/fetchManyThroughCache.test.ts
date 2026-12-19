import { beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db/client';
import { singleFlightLock } from '@template/db/lock/singleFlight/singleFlightLock';
import { cacheKey } from '@template/db/redis/cache/cacheKey';
import { clearCacheKeysMatchingPattern } from '@template/db/redis/cache/clearCacheKeysMatchingPattern';
import { fetchManyThroughCache } from '@template/db/redis/cache/fetchManyThroughCache';
import { markCacheWritten } from '@template/db/redis/cache/transactionOverlay/markCacheWritten';
import { upsertCache } from '@template/db/redis/cache/upsertCache';
import { redisClient } from '@template/db/redis/client';
import { gate } from '@template/db/test/gate';
import * as telemetry from '@template/shared/telemetry';
import superjson from 'superjson';

const keyOf = (id: string): string => cacheKey('cacheManyTest', id);

const fetchRawValue = async <T>(key: string): Promise<T | null> => {
  const payload = await redisClient().get(key);
  return payload === null ? null : superjson.parse<T>(payload);
};

describe('fetchManyThroughCache', () => {
  beforeEach(async () => {
    await redisClient().flushall();
  });

  it('does not publish a value read before a pattern clear that matched the key', async () => {
    const a = keyOf('wild-a');
    const b = keyOf('wild-b');
    const release = gate();
    const readStarted = gate();

    const reading = fetchManyThroughCache<string>([a, b], async () => {
      readStarted.open();
      await release.opened;
      return new Map([
        [a, 'stale-a'],
        [b, 'stale-b'],
      ]);
    });

    await readStarted.opened;
    await clearCacheKeysMatchingPattern(cacheKey('cacheManyTest', {}, [], true));
    release.open();

    expect(await reading).toEqual(['stale-a', 'stale-b']);
    expect(await redisClient().get(a)).toBeNull();
    expect(await redisClient().get(b)).toBeNull();
  });

  it('reads every miss in one call and answers in the order asked, null where nothing loads', async () => {
    const a = keyOf('a');
    const b = keyOf('b');
    const missing = keyOf('missing');
    const asked: (readonly string[])[] = [];

    const values = await fetchManyThroughCache<string>([b, a, missing, a], async (missed) => {
      asked.push(missed);
      return new Map([
        [a, 'alpha'],
        [b, 'beta'],
      ]);
    });

    expect(values).toEqual(['beta', 'alpha', null, 'alpha']);
    expect(asked).toEqual([[b, a, missing]]);
    expect(await fetchRawValue<string>(a)).toBe('alpha');
    expect(await fetchRawValue<string>(b)).toBe('beta');
    expect(await fetchRawValue<string | null>(missing)).toBeNull();
  });

  it('answers a warm cache without calling fetchMisses', async () => {
    const a = keyOf('warm-a');
    const b = keyOf('warm-b');
    await upsertCache(a, 'one');
    await upsertCache(b, 'two');

    let calls = 0;
    const values = await fetchManyThroughCache<string>([a, b], async () => {
      calls += 1;
      return new Map();
    });

    expect(values).toEqual(['one', 'two']);
    expect(calls).toBe(0);
  });

  it('loads only the keys the cache does not hold', async () => {
    const warm = keyOf('mix-warm');
    const cold = keyOf('mix-cold');
    await upsertCache(warm, 'cached');

    const asked: (readonly string[])[] = [];
    const values = await fetchManyThroughCache<string>([warm, cold], async (missed) => {
      asked.push(missed);
      return new Map([[cold, 'fresh']]);
    });

    expect(values).toEqual(['cached', 'fresh']);
    expect(asked).toEqual([[cold]]);
  });

  it('does not publish a value read before the key was cleared', async () => {
    const a = keyOf('clear-a');
    const b = keyOf('clear-b');
    const release = gate();
    const readStarted = gate();

    const reading = fetchManyThroughCache<string>([a, b], async () => {
      readStarted.open();
      await release.opened;
      return new Map([
        [a, 'stale-a'],
        [b, 'fresh-b'],
      ]);
    });

    await readStarted.opened;
    await clearCacheKeysMatchingPattern(a);
    release.open();

    expect(await reading).toEqual(['stale-a', 'fresh-b']);
    expect(await redisClient().get(a)).toBeNull();
    expect(await fetchRawValue<string>(b)).toBe('fresh-b');
  });

  it('runs fetchMisses once when two concurrent callers miss the same batch of keys', async () => {
    const a = keyOf('sf-a');
    const b = keyOf('sf-b');
    let calls = 0;

    const load = async (missed: readonly string[]) => {
      calls += 1;
      await Bun.sleep(60);
      return new Map(missed.map((key) => [key, `value-${calls}-${key}`]));
    };

    const [first, second] = await Promise.all([
      fetchManyThroughCache<string>([a, b], load),
      fetchManyThroughCache<string>([a, b], load),
    ]);

    expect(calls).toBe(1);
    expect(first).toEqual(second);
  });

  it('loads uncontested keys immediately and waits through single-flight for a key another caller holds', async () => {
    const held = keyOf('partial-held');
    const free = keyOf('partial-free');
    const lock = singleFlightLock(held);
    expect(await lock.acquire()).toBe(true);

    const asked: (readonly string[])[] = [];
    const reading = fetchManyThroughCache<string>([held, free], async (missed) => {
      asked.push(missed);
      return new Map([[free, 'loaded-free']]);
    });

    await Bun.sleep(40);
    await upsertCache(held, 'from-holder');
    await lock.release();

    expect(await reading).toEqual(['from-holder', 'loaded-free']);
    expect(asked).toEqual([[free]]);
  });

  it('takes over and publishes a contested key when its previous holder exits without publishing', async () => {
    const a = keyOf('takeover-a');
    const b = keyOf('takeover-b');
    const lock = singleFlightLock(a);
    expect(await lock.acquire()).toBe(true);

    const asked: (readonly string[])[] = [];
    const reading = fetchManyThroughCache<string>([a, b], async (missed) => {
      asked.push(missed);
      return new Map(missed.map((key) => [key, `loaded-${key}`]));
    });

    await Bun.sleep(40);
    await lock.release();

    expect(await reading).toEqual([`loaded-${a}`, `loaded-${b}`]);
    expect(asked).toEqual([[b], [a]]);
    expect(await fetchRawValue<string>(a)).toBe(`loaded-${a}`);
    expect(await fetchRawValue<string>(b)).toBe(`loaded-${b}`);
  });

  it('keeps a value another writer put in the cache while the batch was loading', async () => {
    const a = keyOf('upsert-a');
    const b = keyOf('upsert-b');
    const release = gate();
    const readStarted = gate();

    const reading = fetchManyThroughCache<string>([a, b], async () => {
      readStarted.open();
      await release.opened;
      return new Map([
        [a, 'old-a'],
        [b, 'fresh-b'],
      ]);
    });

    await readStarted.opened;
    await upsertCache(a, 'newer-a');
    release.open();

    expect(await reading).toEqual(['old-a', 'fresh-b']);
    expect(await fetchRawValue<string>(a)).toBe('newer-a');
    expect(await fetchRawValue<string>(b)).toBe('fresh-b');
  });

  it('never deadlocks when two concurrent waiters take over split contested locks', async () => {
    const a = keyOf('deadlock-a');
    const b = keyOf('deadlock-b');
    const holderA = singleFlightLock(a);
    const holderB = singleFlightLock(b);
    expect(await holderA.acquire()).toBe(true);
    expect(await holderB.acquire()).toBe(true);

    const load = async (missed: readonly string[]) => {
      await Bun.sleep(20);
      return new Map(missed.map((key) => [key, `val-${key}`]));
    };

    const startedAt = Date.now();
    const first = fetchManyThroughCache<string>([a, b], load);
    const second = fetchManyThroughCache<string>([b, a], load);

    await Bun.sleep(40);
    await Promise.all([holderA.release(), holderB.release()]);

    const [resFirst, resSecond] = await Promise.all([first, second]);
    expect(Date.now() - startedAt).toBeLessThan(2_000);
    expect(resFirst).toEqual([`val-${a}`, `val-${b}`]);
    expect(resSecond).toEqual([`val-${b}`, `val-${a}`]);
  });

  it('batches misses inside a transaction overlay, respects written marks, and publishes only on commit', async () => {
    const a = keyOf('txn-a');
    const b = keyOf('txn-b');
    const c = keyOf('txn-c');
    await upsertCache(a, 'warm-a');
    await upsertCache(b, 'stale-b');

    const asked: (readonly string[])[] = [];
    await db.txn(async () => {
      await markCacheWritten([b]);
      const first = await fetchManyThroughCache<string>([a, b, c], async (missed) => {
        asked.push(missed);
        return new Map([
          [b, 'fresh-b'],
          [c, 'fresh-c'],
        ]);
      });
      expect(first).toEqual(['warm-a', 'fresh-b', 'fresh-c']);
      expect(await redisClient().get(c)).toBeNull();

      const second = await fetchManyThroughCache<string>([b, c], async () => {
        asked.push(['should-not-run']);
        return new Map();
      });
      expect(second).toEqual(['fresh-b', 'fresh-c']);
    });

    expect(asked).toEqual([[c, b]]);
    expect(await fetchRawValue<string>(b)).toBe('fresh-b');
    expect(await fetchRawValue<string>(c)).toBe('fresh-c');
  });

  it('drops overlay entries computed by fetchManyThroughCache when the transaction rolls back', async () => {
    const a = keyOf('rb-a');
    const b = keyOf('rb-b');

    await db
      .txn(async () => {
        const values = await fetchManyThroughCache<string>(
          [a, b],
          async () =>
            new Map([
              [a, 'uncommitted-a'],
              [b, 'uncommitted-b'],
            ]),
        );
        expect(values).toEqual(['uncommitted-a', 'uncommitted-b']);
        throw new Error('rollback');
      })
      .catch(() => {});

    expect(await redisClient().get(a)).toBeNull();
    expect(await redisClient().get(b)).toBeNull();
  });

  it('does not duplicate a key in fetchMisses when markCacheWritten fires during a transaction MGET', async () => {
    const a = keyOf('txn-race-a');
    const b = keyOf('txn-race-b');
    const redis = redisClient();
    const realMget = redis.mget.bind(redis);
    let hasTriggered = false;
    const mgetSpy = spyOn(redis, 'mget').mockImplementation(((
      ...args: Parameters<typeof realMget>
    ) => {
      if (!hasTriggered) {
        hasTriggered = true;
        void markCacheWritten([a]);
      }
      return realMget(...args);
    }) as typeof redis.mget);

    const asked: (readonly string[])[] = [];
    try {
      await db.txn(async () => {
        const values = await fetchManyThroughCache<string>([a, b], async (missed) => {
          asked.push(missed);
          return new Map([
            [a, 'val-a'],
            [b, 'val-b'],
          ]);
        });
        expect(values).toEqual(['val-a', 'val-b']);
      });
    } finally {
      mgetSpy.mockRestore();
    }

    expect(asked).toEqual([[a, b]]);
  });

  it('rechecks Redis after acquiring an uncontested lock when another caller filled the key after the initial MGET', async () => {
    const a = keyOf('recheck-p1-a');
    const b = keyOf('recheck-p1-b');
    const redis = redisClient();
    const realMget = redis.mget.bind(redis);
    let mgetCalls = 0;
    const mgetSpy = spyOn(redis, 'mget').mockImplementation((async (
      ...args: Parameters<typeof realMget>
    ) => {
      mgetCalls += 1;
      const result = await realMget(...args);
      if (mgetCalls === 1) await upsertCache(a, 'filled-before-lock');
      return result;
    }) as typeof redis.mget);

    const asked: (readonly string[])[] = [];
    try {
      const values = await fetchManyThroughCache<string>([a, b], async (missed) => {
        asked.push(missed);
        return new Map([[b, 'loaded-b']]);
      });
      expect(values).toEqual(['filled-before-lock', 'loaded-b']);
    } finally {
      mgetSpy.mockRestore();
    }

    expect(asked).toEqual([[b]]);
  });

  it('emits one batch span and tallied read counters without leaking key ids', async () => {
    const warm = cacheKey('Widget', 'b-warm');
    const cold = cacheKey('Widget', 'b-cold');
    const corrupt = cacheKey('Widget', 'b-corrupt');
    await upsertCache(warm, 'warm-val');
    await redisClient().set(corrupt, '{not-json');

    let spanName = '';
    const spanAttrs: Record<string, unknown> = {};
    const readCounters: Array<{ value: number; attributes: Record<string, unknown> }> = [];
    const spanSpy = spyOn(telemetry, 'withSpan').mockImplementation(((
      name: string,
      options: { attributes?: Record<string, unknown> },
      run: (span: { setAttribute: (k: string, v: unknown) => void }) => unknown,
    ) => {
      spanName = name;
      Object.assign(spanAttrs, options.attributes);
      return run({
        setAttribute: (k, v) => {
          spanAttrs[k] = v;
        },
      });
    }) as typeof telemetry.withSpan);
    const counterSpy = spyOn(telemetry, 'incrementCounter').mockImplementation(((
      name: string,
      value: number,
      attributes?: Record<string, unknown>,
    ) => {
      if (name === 'cache.read') readCounters.push({ value, attributes: attributes ?? {} });
    }) as typeof telemetry.incrementCounter);

    try {
      const values = await fetchManyThroughCache<string>(
        [warm, cold, corrupt, warm],
        async () =>
          new Map([
            [cold, 'cold-val'],
            [corrupt, 'fixed-val'],
          ]),
      );
      expect(values).toEqual(['warm-val', 'cold-val', 'fixed-val', 'warm-val']);
    } finally {
      spanSpy.mockRestore();
      counterSpy.mockRestore();
    }

    expect(spanName).toBe('cacheMany Widget');
    expect(spanAttrs).toEqual({
      'cache.accessor': 'Widget',
      'cache.batch_size': 3,
      'cache.hits': 1,
      'cache.misses': 1,
      'cache.errors': 1,
    });
    expect(readCounters.map((c) => c.attributes.result).sort()).toEqual(['error', 'hit', 'miss']);
    expect(JSON.stringify([spanAttrs, readCounters])).not.toContain('b-warm');
  });

  it('counts every key as error and publishes nothing when MGET fails', async () => {
    const a = cacheKey('Widget', 'e1');
    const b = cacheKey('Widget', 'e2');
    const mgetSpy = spyOn(redisClient(), 'mget').mockRejectedValueOnce(new Error('down'));
    const spanAttrs: Record<string, unknown> = {};
    const spanSpy = spyOn(telemetry, 'withSpan').mockImplementation(((
      _name: string,
      options: { attributes?: Record<string, unknown> },
      run: (span: { setAttribute: (k: string, v: unknown) => void }) => unknown,
    ) => {
      Object.assign(spanAttrs, options.attributes);
      return run({
        setAttribute: (k, v) => {
          spanAttrs[k] = v;
        },
      });
    }) as typeof telemetry.withSpan);

    try {
      const values = await fetchManyThroughCache<string>(
        [a, b],
        async () =>
          new Map([
            [a, 'val-a'],
            [b, 'val-b'],
          ]),
      );
      expect(values).toEqual(['val-a', 'val-b']);
    } finally {
      mgetSpy.mockRestore();
      spanSpy.mockRestore();
    }

    expect(await redisClient().get(a)).toBeNull();
    expect(await redisClient().get(b)).toBeNull();
    expect(spanAttrs).toMatchObject({
      'cache.batch_size': 2,
      'cache.hits': 0,
      'cache.misses': 0,
      'cache.errors': 2,
    });
  });
});
