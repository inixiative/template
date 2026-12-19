/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { LogScope, log } from '@template/shared/logger';
import {
  ConcurrencyType,
  minimumConcurrencyLimitFor,
  runAllWithConcurrencyLimit,
} from '@template/shared/utils';
import { makeUnrefInterval } from '#/lib/utils/makeUnrefInterval';
import { connectionsById, removeConnection } from '#/ws/registry';
import type { StreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

const REAUTHORIZE_INTERVAL_MS = 45_000;

const waitingSockets = new Set<WSSocket>();
let reauthorization: Promise<void> | undefined;

const reauthorizeWaitingSockets = async (): Promise<void> => {
  while (waitingSockets.size) {
    const batch = [...waitingSockets].map((ws) => ({
      ws,
      accessChangeCount: ws.data.accessChangeCount,
    }));
    waitingSockets.clear();
    const probes = new Map<string, Promise<StreamAccess>>();
    const tasks = batch.map(({ ws, accessChangeCount }) => async () => {
      try {
        await ws.data.queue.run(async () => {
          if (
            !connectionsById.has(ws.data.connectionId) ||
            accessChangeCount !== ws.data.accessChangeCount
          )
            return;
          const { reauthorizeSubscriptions } = await import('#/ws/reauthorizeSubscriptions');
          await reauthorizeSubscriptions(ws, accessChangeCount, probes);
        });
      } catch (err) {
        log.error(
          `ws stream re-authorization failed: ${err instanceof Error ? err.message : String(err)}`,
          LogScope.ws,
        );
        if (ws.readyState === WebSocket.OPEN) ws.close(1011, 're-authorization failed');
        removeConnection(ws);
      }
    });
    await runAllWithConcurrencyLimit(
      tasks,
      minimumConcurrencyLimitFor([ConcurrencyType.db, ConcurrencyType.socket]),
    );
  }
  reauthorization = undefined;
};

export const reauthorizeOpenSubscriptions = (affected?: WSSocket[]): Promise<void> => {
  if (!affected && reauthorization) return reauthorization;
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
