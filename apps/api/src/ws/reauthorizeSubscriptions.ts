/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { retryableErrorFrame } from '@template/shared/ws';
import { sendTo } from '#/ws/delivery';
import { wireChannelOf } from '#/ws/meChannel';
import { type ProbeAccess, reprobeChannelAccess } from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { rejectSpoofAndClearSocketIdentity } from '#/ws/rejectSpoofAndClearSocketIdentity';
import type { RouteAccess } from '#/ws/routeAccess';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import { unsubscribeFromChannel } from '#/ws/subscriptions';
import type { WSSocket } from '#/ws/types';

const reprobeOrRetryable = (probe: Promise<ProbeAccess>): Promise<ProbeAccess> =>
  probe.catch((): ProbeAccess => 'retryable');

const rejectChannel = (
  ws: WSSocket,
  indexedChannel: string,
  wireChannel: string,
  access: Exclude<RouteAccess, 'granted'>,
): void => {
  unsubscribeFromChannel(ws, indexedChannel);
  sendTo(
    ws,
    access === 'rejected'
      ? { type: 'subscribeRejected', channel: wireChannel }
      : retryableErrorFrame({ action: 'subscribe', channel: wireChannel }),
  );
};

export const reauthorizeSubscriptions = async (ws: WSSocket): Promise<void> => {
  const { headers, userId, streams, channels } = ws.data;
  for (const stream of [...streams]) {
    const access = await reprobeOrRetryable(reprobeStreamAccess(headers, stream, userId));
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access === 'spoofRejected') return rejectSpoofAndClearSocketIdentity(ws);
    if (access !== 'granted' && streams.has(stream)) rejectDataStream(ws, stream, access);
  }
  for (const channel of [...channels]) {
    const wireChannel = wireChannelOf(channel);
    const access = await reprobeOrRetryable(reprobeChannelAccess(headers, wireChannel, userId));
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access === 'spoofRejected') return rejectSpoofAndClearSocketIdentity(ws);
    if (access !== 'granted' && channels.has(channel))
      rejectChannel(ws, channel, wireChannel, access);
  }
};
