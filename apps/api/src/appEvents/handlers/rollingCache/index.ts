import {
  type RollingCacheLeafStuckPayload,
  rollingCacheLeafStuck,
} from '#/appEvents/handlers/rollingCache/rollingCacheLeafStuck';
import {
  type RollingCacheRefreshedPayload,
  rollingCacheRefreshed,
} from '#/appEvents/handlers/rollingCache/rollingCacheRefreshed';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type RollingCacheAppEventPayloads = {
  'rollingCache.leafStuck': RollingCacheLeafStuckPayload;
  'rollingCache.refreshed': RollingCacheRefreshedPayload;
};

export const rollingCacheAppEventNames = {
  rollingCacheLeafStuck: 'rollingCache.leafStuck',
  rollingCacheRefreshed: 'rollingCache.refreshed',
} as const;

export const rollingCacheAppEventHandlers: Record<
  keyof RollingCacheAppEventPayloads,
  AppEventHandlerFn
> = {
  'rollingCache.leafStuck': rollingCacheLeafStuck,
  'rollingCache.refreshed': rollingCacheRefreshed,
};
