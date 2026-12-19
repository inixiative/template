/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */

import { wireChannelOf } from '#/ws/meChannel';
import { reprobeChannelAccess } from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import type { RouteAccess } from '#/ws/routeAccess';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

const reprobeOrRetryable = (probe: Promise<RouteAccess>): Promise<RouteAccess> =>
  probe.catch((): RouteAccess => 'retryable');

export const reauthorizeStreams = async (ws: WSSocket): Promise<void> => {
  for (const stream of [...ws.data.streams]) {
    const access = await reprobeOrRetryable(reprobeStreamAccess(ws.data.headers, stream));
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access !== 'granted' && ws.data.streams.has(stream)) rejectDataStream(ws, stream, access);
  }
  for (const channel of [...ws.data.channels]) {
    const wireChannel = wireChannelOf(channel);
    const access = await reprobeOrRetryable(reprobeChannelAccess(ws.data.headers, wireChannel));
    if (!connectionsById.has(ws.data.connectionId)) return;
    if (access !== 'granted' && ws.data.channels.has(channel)) rejectChannel(ws, channel, access);
  }
};
