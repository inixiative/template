/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { LogScope, log } from '@template/shared/logger';
import { isEmptyObject } from 'es-toolkit';
import { makeUnrefInterval } from '#/lib/utils/makeUnrefInterval';
import { SPOOF_USER_EMAIL_HEADER } from '#/lib/utils/spoofHeaders';
import { wireChannelOf } from '#/ws/meChannel';
import { reprobeChannelAccess, type SocketAccess } from '#/ws/probe';
import { connectionsById, removeConnection } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { rejectSpoofAndClearSocketIdentity } from '#/ws/rejectSpoofAndClearSocketIdentity';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

const REAUTHORIZE_INTERVAL_MS = 45_000;

const reprobeOrRetryable = (probe: Promise<SocketAccess>): Promise<SocketAccess> =>
  probe.catch((): SocketAccess => 'retryable');

const reauthorizeSubscriptions = async (ws: WSSocket): Promise<void> => {
  const { headers, userId, streams, channels } = ws.data;
  for (const stream of [...streams]) {
    const access = await reprobeOrRetryable(reprobeStreamAccess(headers, stream, userId));
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access === 'spoofRejected') return rejectSpoofAndClearSocketIdentity(ws);
    if (access !== 'granted' && streams.has(stream)) rejectDataStream(ws, stream, access);
  }
  for (const channel of [...channels]) {
    const access = await reprobeOrRetryable(
      reprobeChannelAccess(headers, wireChannelOf(channel), userId),
    );
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access === 'spoofRejected') return rejectSpoofAndClearSocketIdentity(ws);
    if (access !== 'granted' && channels.has(channel)) rejectChannel(ws, channel, access);
  }
};

// A queued re-authorization that has not started yet reads the newest access anyway; a running one may not.
const queuedSockets = new WeakSet<WSSocket>();

const reauthorizeQueued = async (ws: WSSocket): Promise<void> => {
  queuedSockets.add(ws);
  try {
    await ws.data.queue.run(() => {
      queuedSockets.delete(ws);
      return reauthorizeSubscriptions(ws);
    });
  } catch (err) {
    log.error(
      `ws subscription re-authorization failed: ${err instanceof Error ? err.message : String(err)}`,
      LogScope.ws,
    );
    if (ws.readyState === WebSocket.OPEN) ws.close(1011, 're-authorization failed');
    removeConnection(ws);
  }
};

export const reauthorizeOpenSubscriptions = async (
  sockets: Iterable<WSSocket> = connectionsById.values(),
): Promise<void> => {
  // A socket with no subscriptions yet still queues: an in-flight subscribe registers only after its probe.
  const due = [...sockets].filter((ws) => !queuedSockets.has(ws));
  await Promise.all(due.map(reauthorizeQueued));
};

// A spoofing socket also depends on its superadmin, and a userless socket on its token, neither of which is its userId.
const isAffectedSocket = (ws: WSSocket, affectedUserIds: ReadonlySet<string>): boolean => {
  const { userId, headers } = ws.data;
  return userId
    ? affectedUserIds.has(userId) || Boolean(headers[SPOOF_USER_EMAIL_HEADER])
    : !isEmptyObject(headers);
};

// `null` means the change can reach anyone, so every open socket is re-authorized.
export const reauthorizeAffectedSubscriptions = (
  affectedUserIds: string[] | null,
): Promise<void> => {
  const affected = affectedUserIds && new Set(affectedUserIds);
  return reauthorizeOpenSubscriptions(
    [...connectionsById.values()].filter((ws) => !affected || isAffectedSocket(ws, affected)),
  );
};

const reauthorizeOpenSubscriptionsInterval = makeUnrefInterval({
  intervalMs: REAUTHORIZE_INTERVAL_MS,
  tick: () => void reauthorizeOpenSubscriptions(),
});

export const startReauthorizeOpenSubscriptionsInterval = reauthorizeOpenSubscriptionsInterval.start;
export const stopReauthorizeOpenSubscriptionsInterval = reauthorizeOpenSubscriptionsInterval.stop;
