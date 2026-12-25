/**
 * @atlas
 * @kind service
 * @partOf primitive:caching, infrastructure:redis
 * @uses none
 */
import { INITIAL_GENERATION } from '@template/db/redis/cache/generation/fetchCacheGeneration';
import { generationKey } from '@template/db/redis/cache/generation/generationKey';
import { parseCachedValue } from '@template/db/redis/cache/parseCachedValue';
import { resolveTtl } from '@template/db/redis/cache/resolveTtl';
import type { CacheReadResult } from '@template/db/redis/cache/telemetry/withCacheSpan';
import {
  type CacheOverlay,
  isWrittenInTransaction,
  onOverlayKeys,
} from '@template/db/redis/cache/transactionOverlay/cacheOverlay';
import { redisClient } from '@template/db/redis/client';
import { log } from '@template/shared/logger';
import { partition } from 'es-toolkit';
import superjson from 'superjson';

export const fetchManyThroughTransactionCacheOverlay = <T>(
  overlay: CacheOverlay,
  uniqueKeys: readonly string[],
  fetchMisses: (missedKeys: readonly string[]) => Promise<ReadonlyMap<string, T>>,
  ttl: number | ((value: T | null) => number),
  setResult: (key: string, result: CacheReadResult) => void,
): Promise<Map<string, T | null>> =>
  onOverlayKeys(overlay, uniqueKeys, async () => {
    const valueByKey = new Map<string, T | null>();
    const remainingKeys: string[] = [];
    for (const key of uniqueKeys) {
      const held = overlay.values.get(key);
      if (held) {
        setResult(key, 'hit');
        valueByKey.set(key, superjson.parse<T | null>(held.payload));
      } else {
        remainingKeys.push(key);
      }
    }
    if (remainingKeys.length === 0) return valueByKey;

    const [writtenKeys, unwrittenKeys] = partition(remainingKeys, (key) =>
      isWrittenInTransaction(overlay, key),
    );
    const redis = redisClient();
    const rawPayloadsAndGenerations = await redis
      .mget(...unwrittenKeys, ...remainingKeys.map(generationKey))
      .catch((error) => {
        log.error('Cache batch read error inside transaction:', error);
        return null;
      });

    const missedKeys: string[] = [];
    for (const [i, key] of unwrittenKeys.entries()) {
      const parsed = rawPayloadsAndGenerations
        ? parseCachedValue<T | null>(rawPayloadsAndGenerations[i] ?? null, key)
        : ({ result: 'error' } as const);
      if (parsed.result === 'hit') {
        setResult(key, 'hit');
        overlay.values.set(key, { payload: parsed.payload, generation: null, ttlSeconds: 0 });
        valueByKey.set(key, parsed.value);
      } else {
        if (parsed.result === 'error') setResult(key, 'error');
        missedKeys.push(key);
      }
    }
    missedKeys.push(...writtenKeys);

    if (missedKeys.length > 0) {
      const fetchedByKey = await fetchMisses(missedKeys);
      const generationByKey = new Map(
        remainingKeys.map((key, i) => [
          key,
          rawPayloadsAndGenerations
            ? (rawPayloadsAndGenerations[unwrittenKeys.length + i] ?? INITIAL_GENERATION)
            : null,
        ]),
      );
      for (const key of missedKeys) {
        const value = fetchedByKey.get(key) ?? null;
        valueByKey.set(key, value);
        overlay.values.set(key, {
          payload: superjson.stringify(value),
          ttlSeconds: resolveTtl(value, ttl),
          generation: generationByKey.get(key) ?? null,
        });
      }
    }

    return valueByKey;
  });
