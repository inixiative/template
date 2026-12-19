/**
 * @atlas
 * @kind utils
 * @partOf primitive:caching, infrastructure:observability
 * @uses none
 */
import { cacheAccessor } from '@template/db/redis/cache/telemetry/cacheAccessor';
import type { CacheReadResult } from '@template/db/redis/cache/telemetry/withCacheSpan';
import { incrementCounter, withSpan } from '@template/shared/telemetry';

export const withCacheManySpan = async <T>(
  keys: readonly string[],
  run: (setResult: (key: string, result: CacheReadResult) => void) => Promise<T>,
): Promise<T> => {
  const accessors = new Set(keys.map(cacheAccessor));
  const [onlyAccessor] = accessors;
  const accessor = accessors.size === 1 && onlyAccessor !== undefined ? onlyAccessor : 'mixed';
  const results = new Map<string, CacheReadResult>(keys.map((key) => [key, 'miss']));
  const setResult = (key: string, next: CacheReadResult): void => {
    results.set(key, next);
  };

  return withSpan(
    `cacheMany ${accessor}`,
    { attributes: { 'cache.accessor': accessor, 'cache.batch_size': results.size } },
    async (span) => {
      try {
        return await run(setResult);
      } finally {
        const totals: Record<CacheReadResult, number> = { hit: 0, miss: 0, error: 0 };
        for (const [key, result] of results) {
          totals[result] += 1;
          incrementCounter('cache.read', 1, { accessor: cacheAccessor(key), result });
        }
        span.setAttribute('cache.hits', totals.hit);
        span.setAttribute('cache.misses', totals.miss);
        span.setAttribute('cache.errors', totals.error);
      }
    },
  );
};
