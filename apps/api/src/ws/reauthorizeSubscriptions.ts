/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { wireChannelOf } from '#/ws/meChannel';
import { reprobeChannelAccess, type SocketAccess } from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { rejectSpoofAndClearSocketIdentity } from '#/ws/rejectSpoofAndClearSocketIdentity';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

const reprobeOrRetryable = (probe: Promise<SocketAccess>): Promise<SocketAccess> =>
  probe.catch((): SocketAccess => 'retryable');

export const reauthorizeSubscriptions = async (ws: WSSocket): Promise<void> => {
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
