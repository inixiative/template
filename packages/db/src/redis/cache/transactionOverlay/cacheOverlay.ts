/**
 * @atlas
 * @kind utils
 * @partOf primitive:caching, mutex
 * @uses primitive:shared
 */
import type { Generation } from '@template/db/redis/cache/generation/fetchCacheGeneration';
import { makeSerializedQueue, type SerializedQueue } from '@template/shared/utils';
import { uniq } from 'es-toolkit';

export type OverlayEntry = { payload: string; ttlSeconds: number; generation: Generation | null };

export type CacheOverlay = {
  values: Map<string, OverlayEntry>;
  written: Set<string>;
  queues: Map<string, SerializedQueue>;
};

export const newCacheOverlay = (): CacheOverlay => ({
  values: new Map(),
  written: new Set(),
  queues: new Map(),
});

export const isWrittenInTransaction = (overlay: CacheOverlay, key: string): boolean =>
  overlay.written.has(key);

export const onOverlayKey = <T>(
  overlay: CacheOverlay,
  key: string,
  fn: () => Promise<T>,
): Promise<T> => {
  let queue = overlay.queues.get(key);
  if (!queue) {
    queue = makeSerializedQueue({ onError: () => {} });
    overlay.queues.set(key, queue);
  }
  return queue.run(fn);
};

export const onOverlayKeys = <T>(
  overlay: CacheOverlay,
  keys: readonly string[],
  fn: () => Promise<T>,
): Promise<T> =>
  uniq(keys)
    .sort()
    .reduceRight<() => Promise<T>>((next, key) => () => onOverlayKey(overlay, key, next), fn)();
