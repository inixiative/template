/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses primitive:shared
 */
import { retryableErrorFrame } from '@template/shared/ws';
import { sendTo } from '#/ws/delivery';
import { wireChannelOf } from '#/ws/meChannel';
import type { RouteAccess } from '#/ws/routeAccess';
import { unsubscribeFromChannel } from '#/ws/subscriptions';
import type { WSSocket } from '#/ws/types';

export const rejectChannel = (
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
