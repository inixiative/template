/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */

import { parseChannelKey, refetchQueryEvent, retryableErrorFrame } from '@template/shared/ws';
import { sendTo } from '#/ws/delivery';
import { setSocketIdentityAndDropSubscriptionsOnChange } from '#/ws/identity';
import { wireChannelOf } from '#/ws/meChannel';
import {
  type ProbeAccess,
  reprobeChannelAccess,
  SPOOF_USER_EMAIL_HEADER,
  type WSHeaders,
} from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
import type { RouteAccess } from '#/ws/routeAccess';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import { unsubscribeFromChannel } from '#/ws/subscriptions';
import type { WSSocket } from '#/ws/types';

const credentialKeyOf = (headers: WSHeaders, expectedUserId: string | null): string =>
  JSON.stringify([
    Object.entries(headers).sort(([a], [b]) => a.localeCompare(b)),
    headers[SPOOF_USER_EMAIL_HEADER] ? expectedUserId : null,
  ]);

const rejectChannel = (
  ws: WSSocket,
  indexedChannel: string,
  access: Exclude<RouteAccess, 'granted'>,
): void => {
  const wireChannel = wireChannelOf(indexedChannel);
  unsubscribeFromChannel(ws, indexedChannel);
  sendTo(
    ws,
    access === 'rejected'
      ? { type: 'subscribeRejected', channel: wireChannel }
      : retryableErrorFrame({ action: 'subscribe', channel: wireChannel }),
  );
};

const evictInvalidatedSpoof = (ws: WSSocket): void => {
  for (const stream of [...ws.data.streams]) rejectDataStream(ws, stream, 'rejected');
  for (const channel of [...ws.data.channels]) rejectChannel(ws, channel, 'rejected');
  setSocketIdentityAndDropSubscriptionsOnChange(ws, null, {});
  sendTo(ws, { type: 'spoofRejected' });
};

export const reauthorizeSubscriptions = async (
  ws: WSSocket,
  accessChangeCount: number,
  probes: Map<string, Promise<ProbeAccess>>,
): Promise<void> => {
  const { headers, streams, channels, userId } = ws.data;
  const isCurrent = () =>
    connectionsById.has(ws.data.connectionId) && accessChangeCount === ws.data.accessChangeCount;
  const credentialKey = credentialKeyOf(headers, userId);

  const probe = (kind: 'stream' | 'channel', name: string) => {
    const key = JSON.stringify([credentialKey, kind, name]);
    let result = probes.get(key);
    if (!result) {
      const check = kind === 'stream' ? reprobeStreamAccess : reprobeChannelAccess;
      result = check(headers, name, userId).catch((): ProbeAccess => 'retryable');
      probes.set(key, result);
    }
    return result;
  };

  for (const stream of [...streams]) {
    if (!isCurrent()) return;
    const access = await probe('stream', stream);
    if (!isCurrent()) return;
    if (access === 'spoofRejected') return evictInvalidatedSpoof(ws);
    if (!streams.has(stream)) continue;
    if (access !== 'granted') rejectDataStream(ws, stream, access);
  }
  for (const channel of [...channels]) {
    if (!isCurrent()) return;
    const access = await probe('channel', wireChannelOf(channel));
    if (!isCurrent()) return;
    if (access === 'spoofRejected') return evictInvalidatedSpoof(ws);
    if (!channels.has(channel)) continue;
    if (access !== 'granted') rejectChannel(ws, channel, access);
  }
  if (!isCurrent()) return;

  const pausedDelivery = ws.data.pausedDelivery;
  ws.data.pausedDelivery = undefined;
  if (!pausedDelivery) return;
  for (const stream of pausedDelivery.missedStreams) {
    if (streams.has(stream)) resyncDataStream(ws, stream);
  }
  for (const channel of pausedDelivery.missedChannels) {
    if (channels.has(channel))
      sendTo(ws, refetchQueryEvent(parseChannelKey(wireChannelOf(channel))));
  }
};
