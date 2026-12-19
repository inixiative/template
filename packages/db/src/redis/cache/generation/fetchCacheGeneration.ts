/**
 * @atlas
 * @kind query
 * @partOf primitive:caching, infrastructure:redis
 * @uses none
 */
import { generationKey } from '@template/db/redis/cache/generation/generationKey';
import type { redisClient } from '@template/db/redis/client';
import { log } from '@template/shared/logger';

export type Generation = string;

export const INITIAL_GENERATION: Generation = '0';

export const fetchCacheGeneration = async (
  redis: ReturnType<typeof redisClient>,
  key: string,
): Promise<Generation | null> => {
  try {
    return (await redis.get(generationKey(key))) ?? INITIAL_GENERATION;
  } catch (error) {
    log.error(`Cache generation read error for key ${key}:`, error);
    return null;
  }
};
