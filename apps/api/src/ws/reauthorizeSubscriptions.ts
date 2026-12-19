/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */

import { parseChannelKey, refetchQueryEvent } from '@template/shared/ws';
import { sendTo } from '#/ws/delivery';
import { wireChannelOf } from '#/ws/meChannel';
import { reprobeChannelAccess } from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
import { reprobeStreamAccess, type StreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

export const reauthorizeSubscriptions = async (
  ws: WSSocket,
  accessChangeCount: number,
  probes: Map<string, Promise<StreamAccess>>,
): Promise<void> => {
  const { headers, streams, channels, projectedStreams, paused } = ws.data;
  const isCurrent = () =>
    connectionsById.has(ws.data.connectionId) && accessChangeCount === ws.data.accessChangeCount;
  const probe = (kind: 'stream' | 'channel', name: string) => {
    const key = JSON.stringify([headers.authorization, headers['x-spoof-user-email'], kind, name]);
    let result = probes.get(key);
    if (!result) {
      const check = kind === 'stream' ? reprobeStreamAccess : reprobeChannelAccess;
      result = check(headers, name).catch((): StreamAccess => 'retryable');
      probes.set(key, result);
    }
    return result;
  };
  const streamChecks = new Map<string, StreamAccess>();
  for (const stream of streams) {
    if (!isCurrent()) return;
    streamChecks.set(stream, await probe('stream', stream));
  }
  const channelChecks = new Map<string, StreamAccess>();
  for (const channel of channels) {
    if (!isCurrent()) return;
    channelChecks.set(channel, await probe('channel', wireChannelOf(channel)));
  }
  if (!isCurrent()) return;
  ws.data.paused = undefined;
  for (const [stream, access] of streamChecks) {
    if (!streams.has(stream)) continue;
    if (access === 'rejected' || access === 'retryable') rejectDataStream(ws, stream, access);
    else if (
      paused?.missedStreams.has(stream) ||
      (typeof access === 'function') !== projectedStreams.has(stream) ||
      (paused && typeof access === 'function')
    )
      resyncDataStream(ws, stream);
    else if (typeof access === 'function') projectedStreams.set(stream, access);
  }
  for (const [channel, access] of channelChecks) {
    if (!channels.has(channel)) continue;
    if (access === 'rejected' || access === 'retryable') rejectChannel(ws, channel, access);
    else if (paused?.missedChannels.has(channel))
      sendTo(ws, { data: refetchQueryEvent(parseChannelKey(wireChannelOf(channel))) });
  }
};
