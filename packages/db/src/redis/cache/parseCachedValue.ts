/**
 * @atlas
 * @kind utils
 * @partOf primitive:caching, infrastructure:redis
 * @uses none
 */
import { log } from '@template/shared/logger';
import superjson from 'superjson';

export type CacheRead<T> =
  | { result: 'hit'; value: T; payload: string }
  | { result: 'miss' | 'error' };

export const parseCachedValue = <T>(payload: string | null, key: string): CacheRead<T> => {
  if (payload === null) return { result: 'miss' };
  try {
    const value = superjson.parse<T>(payload);
    if (value !== undefined) return { result: 'hit', value, payload };
  } catch (error) {
    log.error(`Cache payload parse error for key ${key}:`, error);
    return { result: 'error' };
  }
  return { result: 'miss' };
};
