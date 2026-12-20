/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses primitive:shared
 */
import { sendTo } from '#/ws/delivery';
import { setSocketIdentityAndDropSubscriptionsOnChange } from '#/ws/identity';
import { wireChannelOf } from '#/ws/meChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { unsubscribeFromChannel } from '#/ws/subscriptions';
import type { WSSocket } from '#/ws/types';

export const rejectSpoofAndClearSocketIdentity = (ws: WSSocket): void => {
  for (const stream of [...ws.data.streams]) rejectDataStream(ws, stream, 'rejected');
  for (const channel of [...ws.data.channels]) {
    const wireChannel = wireChannelOf(channel);
    unsubscribeFromChannel(ws, channel);
    sendTo(ws, { type: 'subscribeRejected', channel: wireChannel });
  }
  setSocketIdentityAndDropSubscriptionsOnChange(ws, null, {});
  sendTo(ws, { type: 'spoofRejected' });
};
