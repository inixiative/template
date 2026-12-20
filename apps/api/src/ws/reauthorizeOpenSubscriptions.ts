/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { db } from '@template/db';
import { LogScope, log } from '@template/shared/logger';
import { ConcurrencyType, minimumConcurrencyLimitFor } from '@template/shared/utils';
import { makeUnrefInterval } from '#/lib/utils/makeUnrefInterval';
import type { IdentityResolution } from '#/ws/probe';
import { reauthorizeSubscriptions } from '#/ws/reauthorizeSubscriptions';
import { connectionsById, removeConnection } from '#/ws/registry';
import type { RouteAccess } from '#/ws/routeAccess';
import type { WSSocket } from '#/ws/types';

const REAUTHORIZE_INTERVAL_MS = 45_000;

const waitingSockets = new Set<WSSocket>();
let reauthorization: Promise<void> | undefined;

const reauthorizeWaitingSockets = async (): Promise<void> => {
  try {
    while (waitingSockets.size) {
      const batch = [...waitingSockets].map((ws) => ({
        ws,
        accessChangeCount: ws.data.accessChangeCount,
      }));
      waitingSockets.clear();
      const probes = new Map<string, Promise<RouteAccess>>();
      const identities = new Map<string, Promise<IdentityResolution>>();
      const tasks = batch.map(({ ws, accessChangeCount }) => async () => {
        try {
          await ws.data.queue.run(async () => {
            if (
              !connectionsById.has(ws.data.connectionId) ||
              accessChangeCount !== ws.data.accessChangeCount
            )
              return;
            await reauthorizeSubscriptions(ws, accessChangeCount, probes, identities);
          });
        } catch (err) {
          log.error(
            `ws subscription re-authorization failed: ${err instanceof Error ? err.message : String(err)}`,
            LogScope.ws,
          );
          if (ws.readyState === WebSocket.OPEN) ws.close(1011, 're-authorization failed');
          removeConnection(ws);
        }
      });
      await db.parallel(tasks, {
        concurrency: minimumConcurrencyLimitFor([ConcurrencyType.db, ConcurrencyType.socket]),
      });
    }
  } finally {
    reauthorization = undefined;
  }
};

export const reauthorizeOpenSubscriptions = (affected?: WSSocket[]): Promise<void> => {
  for (const ws of affected ?? connectionsById.values())
    if (ws.data.streams.size || ws.data.channels.size) waitingSockets.add(ws);
  if (!waitingSockets.size) return Promise.resolve();
  reauthorization ??= Promise.resolve().then(reauthorizeWaitingSockets);
  return reauthorization;
};

const reauthorizeOpenSubscriptionsInterval = makeUnrefInterval({
  intervalMs: REAUTHORIZE_INTERVAL_MS,
  tick: () => void reauthorizeOpenSubscriptions(),
});

export const startReauthorizeOpenSubscriptionsInterval = reauthorizeOpenSubscriptionsInterval.start;
export const stopReauthorizeOpenSubscriptionsInterval = reauthorizeOpenSubscriptionsInterval.stop;
