/**
 * @atlas
 * @kind constructor
 * @constructs broadcastRegistry
 * @partOf primitive:shared
 * @uses none
 */
import { throwIfFailures } from '@template/shared/utils/throwIfFailures';

export type BroadcastRegistry<A> = {
  register: (name: string, adapter: A) => void;
  unregister: (name: string) => void;
  get: (name: string) => A;
  resolveOrThrow: (name: string | undefined, fallback: string) => A;
  broadcast: <R>(fn: (adapter: A) => Promise<R>) => Promise<R[]>;
  has: (name: string) => boolean;
  names: () => string[];
};

export const makeBroadcastRegistry = <A>(): BroadcastRegistry<A> => {
  const map = new Map<string, A>();
  return {
    register: (name, adapter) => {
      map.set(name, adapter);
    },
    unregister: (name) => {
      map.delete(name);
    },
    get: (name) => {
      const adapter = map.get(name);
      if (!adapter) throw new Error(`Adapter not found: ${name}`);
      return adapter;
    },
    resolveOrThrow: (name, fallback) => {
      const adapter = name !== undefined ? map.get(name) : undefined;
      if (adapter) return adapter;
      const defaultAdapter = map.get(fallback);
      if (!defaultAdapter) throw new Error(`Default adapter not found: ${fallback}`);
      return defaultAdapter;
    },
    broadcast: async <R>(fn: (adapter: A) => Promise<R>): Promise<R[]> => {
      const settled = await Promise.allSettled(Array.from(map.values()).map(fn));
      const errors: unknown[] = [];
      const values: R[] = [];
      for (const result of settled) {
        if (result.status === 'fulfilled') values.push(result.value);
        else errors.push(result.reason);
      }
      throwIfFailures('broadcast adapter failed', errors);
      return values;
    },
    has: (name) => map.has(name),
    names: () => Array.from(map.keys()),
  };
};
