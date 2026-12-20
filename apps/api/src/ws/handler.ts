/**
 * @atlas
 * @kind entrypoint
 * @partOf primitive:websockets
 * @uses none
 */
import { LogScope, log } from '@template/shared/logger';
import { makeSerializedQueue } from '@template/shared/utils';
import { retryableErrorFrame, WS_MAX_PENDING_FRAMES } from '@template/shared/ws';
import type { Server } from 'bun';
import { makeUnrefInterval } from '#/lib/utils/makeUnrefInterval';
import { normalizeEmail } from '#/modules/user/utils/normalizeEmail';
import { closeDataStream, openDataStream } from '#/ws/dataStreams';
import { sendTo } from '#/ws/delivery';
import { countFrameAndCheckOverFrameLimit } from '#/ws/frameRateLimit';
import { setSocketIdentityAndDropSubscriptionsOnChange } from '#/ws/identity';
import { cleanupStaleConnections, updateLastPing } from '#/ws/lifecycle';
import { isMeChannel, meChannel } from '#/ws/meChannel';
import { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
import { probeChannelAccess, resolveIdentity, sanitizeWSHeaders } from '#/ws/probe';
import { registerSocketAccessChangeHandler } from '#/ws/pubsub';
import { addConnection, connectionsById, removeConnection } from '#/ws/registry';
import { subscribeToChannel, unsubscribeFromChannel } from '#/ws/subscriptions';
import type { StreamFrame, WSData, WSMessage, WSSocket } from '#/ws/types';

type WSServer = Server<WSData>;

const staleConnectionCleanupInterval = makeUnrefInterval({
  intervalMs: 60_000,
  tick: () => {
    const cleaned = cleanupStaleConnections();
    if (cleaned > 0) log.info(`Cleaned up ${cleaned} stale WebSocket connections`, LogScope.ws);
  },
});
export const startStaleConnectionCleanupInterval = staleConnectionCleanupInterval.start;
export const stopStaleConnectionCleanupInterval = staleConnectionCleanupInterval.stop;

export const acceptWebSocket = (req: Request, server: WSServer): Response | undefined => {
  const now = Date.now();
  const data: WSData = {
    connectionId: Bun.randomUUIDv7(),
    userId: null,
    headers: {},
    channels: new Set(),
    streams: new Set(),
    heldAppends: new Map(),
    accessChangeCount: 0,
    latestStreamFrames: new Map(),
    connectedAt: now,
    lastPing: now,
    queue: makeSerializedQueue(),
  };
  return server.upgrade(req, { data })
    ? undefined
    : new Response('Upgrade failed', { status: 426 });
};

const parseFrame = (raw: string | Buffer): WSMessage | null => {
  try {
    const parsed: unknown = JSON.parse(raw.toString());
    if (typeof parsed !== 'object' || parsed === null) return null;
    return typeof (parsed as { action?: unknown }).action === 'string'
      ? (parsed as WSMessage)
      : null;
  } catch {
    return null;
  }
};

const isStreamFrame = (msg: WSMessage): msg is StreamFrame =>
  msg.action === 'open' || msg.action === 'close';

// An open a later open or close of the same stream superseded while queued skips its snapshot read;
// it is still answered, since the client counts one answer per open it sent.
const takeLatestStreamFrame = (ws: WSSocket, msg: StreamFrame): boolean => {
  if (ws.data.latestStreamFrames.get(msg.stream) !== msg) return false;
  ws.data.latestStreamFrames.delete(msg.stream);
  return true;
};

const filedUnder = (ws: WSSocket, channel: string): string | null => {
  if (!isMeChannel(channel)) return channel;
  return ws.data.userId ? meChannel(channel, ws.data.userId) : null;
};

const dispatch = async (ws: WSSocket, msg: WSMessage): Promise<void> => {
  switch (msg.action) {
    case 'authenticate': {
      const headers = sanitizeWSHeaders(msg.headers);
      const identity = await resolveIdentity(headers);
      if (!connectionsById.has(ws.data.connectionId)) return;
      if (identity.status === 'retryable') {
        sendTo(ws, retryableErrorFrame(msg));
        return;
      }
      const actor = identity.status === 'resolved' ? identity : null;
      // A spoof header /identify doesn't honor (non-superadmin) is a rejection, not a silent keep.
      const spoofEmail = headers['x-spoof-user-email'];
      if (
        spoofEmail &&
        (!actor?.email || normalizeEmail(actor.email) !== normalizeEmail(spoofEmail))
      ) {
        sendTo(ws, { type: 'spoofRejected' });
        return;
      }
      setSocketIdentityAndDropSubscriptionsOnChange(
        ws,
        actor?.userId ?? null,
        actor ? headers : {},
      );
      sendTo(ws, { type: 'identity', userId: actor?.userId ?? null });
      return;
    }
    case 'logout': {
      setSocketIdentityAndDropSubscriptionsOnChange(ws, null, {});
      sendTo(ws, { type: 'identity', userId: null });
      return;
    }
    case 'subscribe': {
      const { accessChangeCount } = ws.data;
      const access = await probeChannelAccess(ws.data.headers, msg.channel);
      if (!connectionsById.has(ws.data.connectionId)) return;
      if (accessChangeCount !== ws.data.accessChangeCount || access === 'retryable') {
        sendTo(ws, retryableErrorFrame(msg));
        return;
      }
      const indexed = filedUnder(ws, msg.channel);
      if (access !== 'granted' || !indexed) {
        sendTo(ws, { type: 'subscribeRejected', channel: msg.channel });
        return;
      }
      subscribeToChannel(ws, indexed);
      sendTo(ws, { type: 'subscribed', channel: msg.channel });
      return;
    }
    case 'unsubscribe': {
      const indexed = filedUnder(ws, msg.channel);
      if (indexed) unsubscribeFromChannel(ws, indexed);
      sendTo(ws, { type: 'unsubscribed', channel: msg.channel });
      return;
    }
    case 'open': {
      if (!takeLatestStreamFrame(ws, msg)) {
        sendTo(ws, { type: 'opened', stream: msg.stream });
        return;
      }
      await openDataStream(ws, msg.stream);
      return;
    }
    case 'close': {
      takeLatestStreamFrame(ws, msg);
      closeDataStream(ws, msg.stream);
      return;
    }
  }
};

export const websocketHandler = {
  open(ws: WSSocket) {
    registerSocketAccessChangeHandler(pauseAndReauthorizeSubscriptions);
    addConnection(ws);
    sendTo(ws, { type: 'connected', connectionId: ws.data.connectionId });
  },
  close(ws: WSSocket) {
    removeConnection(ws);
  },
  // Returns the dispatch promise: Bun ignores it, tests await it.
  message(ws: WSSocket, raw: string | Buffer) {
    if (countFrameAndCheckOverFrameLimit(ws)) {
      ws.close(1008, 'rate limit exceeded');
      return;
    }
    const msg = parseFrame(raw);
    if (!msg) return;
    // Liveness must not wait behind queued snapshot reads or the periodic stream re-authorization.
    if (msg.action === 'ping') {
      updateLastPing(ws);
      sendTo(ws, { type: 'pong' });
      return;
    }
    if (ws.data.queue.size() >= WS_MAX_PENDING_FRAMES) {
      sendTo(ws, retryableErrorFrame(msg));
      return;
    }
    if (isStreamFrame(msg)) ws.data.latestStreamFrames.set(msg.stream, msg);
    return ws.data.queue
      .run(() => dispatch(ws, msg))
      .catch((err) => {
        log.error(
          `ws dispatch failed (${msg.action}): ${err instanceof Error ? err.message : String(err)}`,
          LogScope.ws,
        );
        sendTo(ws, retryableErrorFrame(msg));
      });
  },
};
