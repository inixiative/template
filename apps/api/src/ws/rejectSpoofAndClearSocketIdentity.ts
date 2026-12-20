/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses primitive:shared
 */
import { sendTo } from '#/ws/delivery';
import { setSocketIdentityAndDropSubscriptionsOnChange } from '#/ws/identity';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import type { WSSocket } from '#/ws/types';

export const rejectSpoofAndClearSocketIdentity = (ws: WSSocket): void => {
  for (const stream of [...ws.data.streams]) rejectDataStream(ws, stream, 'rejected');
  for (const channel of [...ws.data.channels]) rejectChannel(ws, channel, 'rejected');
  setSocketIdentityAndDropSubscriptionsOnChange(ws, null, {});
  sendTo(ws, { type: 'spoofRejected' });
};
