/**
 * @atlas
 * @partOf primitive:caching, infrastructure:redis, infrastructure:prisma
 * @uses infrastructure:observability
 */
import { db } from '@template/db/client';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import { singleFlightLock } from '@template/db/lock/singleFlight/singleFlightLock';
import type { Lock } from '@template/db/lock/types';
import { DEFAULT_TTL } from '@template/db/redis/cache/defaultTtl';
import { fetchThroughCache } from '@template/db/redis/cache/fetchThroughCache';
import { fetchThroughRedisWithSingleFlight } from '@template/db/redis/cache/fetchThroughRedisWithSingleFlight';
import {
  type Generation,
  INITIAL_GENERATION,
} from '@template/db/redis/cache/generation/fetchCacheGeneration';
import { generationKey } from '@template/db/redis/cache/generation/generationKey';
import { parseCachedValue } from '@template/db/redis/cache/parseCachedValue';
import { publishComputed } from '@template/db/redis/cache/publishComputed';
import { resolveTtl } from '@template/db/redis/cache/resolveTtl';
import { withCacheManySpan } from '@template/db/redis/cache/telemetry/withCacheManySpan';
import { fetchManyThroughTransactionCacheOverlay } from '@template/db/redis/cache/transactionOverlay/fetchManyThroughTransactionCacheOverlay';
import { validateCacheKeyHasNoUndefined } from '@template/db/redis/cache/validateCacheKeyHasNoUndefined';
import { redisClient } from '@template/db/redis/client';
import { log } from '@template/shared/logger';
import { uniq } from 'es-toolkit';
import superjson from 'superjson';

export const fetchManyThroughCache = async <T>(
  keys: readonly string[],
  fetchMisses: (missedKeys: readonly string[]) => Promise<Map<string, T>>,
  ttl: number | ((value: T | null) => number) = DEFAULT_TTL,
): Promise<(T | null)[]> => {
  if (keys.length === 0) return [];

  const uniqueKeys = uniq(keys);
  const [onlyKey] = uniqueKeys;
  if (uniqueKeys.length === 1 && onlyKey !== undefined) {
    const value = await fetchThroughCache<T | null>(
      onlyKey,
      async () => (await fetchMisses([onlyKey])).get(onlyKey) ?? null,
      ttl,
    );
    return keys.map(() => value);
  }
  for (const key of uniqueKeys) validateCacheKeyHasNoUndefined(key);

  const fetchNotDeletedMisses = (missedKeys: readonly string[]): Promise<Map<string, T>> =>
    auditActorContext.withoutDeleted(() => fetchMisses(missedKeys)) as Promise<Map<string, T>>;

  return withCacheManySpan(uniqueKeys, async (setResult) => {
    const overlay = db.cacheOverlay();
    if (overlay) {
      const valueByKey = await fetchManyThroughTransactionCacheOverlay(
        overlay,
        uniqueKeys,
        fetchNotDeletedMisses,
        ttl,
        setResult,
      );
      return keys.map((key) => valueByKey.get(key) ?? null);
    }

    const redis = redisClient();
    const rawPayloads = await redis.mget(...uniqueKeys).catch((error) => {
      log.error('Cache batch read error:', error);
      return null;
    });
    if (!rawPayloads) {
      for (const key of uniqueKeys) setResult(key, 'error');
      const fetchedByKey = await fetchNotDeletedMisses(uniqueKeys);
      return keys.map((key) => fetchedByKey.get(key) ?? null);
    }

    const valueByKey = new Map<string, T | null>();
    const missedKeys: string[] = [];
    for (const [i, key] of uniqueKeys.entries()) {
      const parsed = parseCachedValue<T | null>(rawPayloads[i] ?? null, key);
      if (parsed.result === 'hit') {
        setResult(key, 'hit');
        valueByKey.set(key, parsed.value);
      } else {
        if (parsed.result === 'error') setResult(key, 'error');
        missedKeys.push(key);
      }
    }
    if (missedKeys.length === 0) return keys.map((key) => valueByKey.get(key) ?? null);

    const heldLockByKey = new Map<string, Lock>();
    const lockUnavailableKeys: string[] = [];
    const contestedKeys: string[] = [];
    await Promise.all(
      missedKeys.map(async (key) => {
        const lock = singleFlightLock(key);
        try {
          if (await lock.acquire()) heldLockByKey.set(key, lock);
          else contestedKeys.push(key);
        } catch (error) {
          log.error(`Cache lock acquire error for key ${key}:`, error);
          lockUnavailableKeys.push(key);
        }
      }),
    );

    try {
      const heldKeys = [...heldLockByKey.keys()];
      const keysToFetch: string[] = [...lockUnavailableKeys];
      const generationByKey = new Map<string, Generation>();
      if (heldKeys.length > 0) {
        const rawRecheckPayloadsAndGenerations = await redis
          .mget(...heldKeys, ...heldKeys.map(generationKey))
          .catch((error) => {
            log.error('Cache batch recheck error:', error);
            return null;
          });
        const hitLocks: Lock[] = [];
        for (const [i, key] of heldKeys.entries()) {
          const parsed = rawRecheckPayloadsAndGenerations
            ? parseCachedValue<T | null>(rawRecheckPayloadsAndGenerations[i] ?? null, key)
            : ({ result: 'error' } as const);
          if (parsed.result === 'hit') {
            setResult(key, 'hit');
            valueByKey.set(key, parsed.value);
            const lock = heldLockByKey.get(key);
            if (lock) {
              heldLockByKey.delete(key);
              hitLocks.push(lock);
            }
          } else {
            if (parsed.result === 'error') setResult(key, 'error');
            if (rawRecheckPayloadsAndGenerations) {
              generationByKey.set(
                key,
                rawRecheckPayloadsAndGenerations[heldKeys.length + i] ?? INITIAL_GENERATION,
              );
            }
            keysToFetch.push(key);
          }
        }
        if (hitLocks.length > 0) await Promise.all(hitLocks.map((lock) => lock.release()));
      }

      if (keysToFetch.length > 0) {
        const fetchedByKey = await fetchNotDeletedMisses(keysToFetch);
        await Promise.all(
          keysToFetch.map(async (key) => {
            const value = fetchedByKey.get(key) ?? null;
            valueByKey.set(key, value);
            const lock = heldLockByKey.get(key);
            const generation = generationByKey.get(key);
            if (!lock || generation === undefined) return;
            const effectiveTtl = resolveTtl(value, ttl);
            if (effectiveTtl <= 0) return;
            await publishComputed(
              redis,
              key,
              generation,
              lock.holder,
              effectiveTtl,
              superjson.stringify(value),
            );
          }),
        );
      }
    } finally {
      await Promise.all([...heldLockByKey.values()].map((lock) => lock.release()));
    }

    if (contestedKeys.length > 0) {
      await Promise.all(
        contestedKeys.map(async (key) => {
          const value = await fetchThroughRedisWithSingleFlight<T | null>(
            key,
            async () => (await fetchNotDeletedMisses([key])).get(key) ?? null,
            ttl,
            (result) => {
              if (result !== 'miss') setResult(key, result);
            },
          );
          valueByKey.set(key, value);
        }),
      );
    }

    return keys.map((key) => valueByKey.get(key) ?? null);
  });
};
