/**
 * @atlas
 * @kind query
 * @partOf primitive:caching, infrastructure:redis
 * @uses none
 */
import { type CacheRead, parseCachedValue } from '@template/db/redis/cache/parseCachedValue';
import type { redisClient } from '@template/db/redis/client';
import { log } from '@template/shared/logger';

export const fetchCachedValue = async <T>(
  redis: ReturnType<typeof redisClient>,
  key: string,
): Promise<CacheRead<T>> => {
  try {
    return parseCachedValue<T>(await redis.get(key), key);
  } catch (error) {
    log.error(`Cache read error for key ${key}:`, error);
    return { result: 'error' };
  }
};
