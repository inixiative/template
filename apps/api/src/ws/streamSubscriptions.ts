/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses none
 */
import {
  addConnectionIdToIndex,
  connectionIdsByStream,
  removeConnectionIdFromIndex,
} from '#/ws/registry';
import type { WSSocket } from '#/ws/types';

export const subscribeToStream = (ws: WSSocket, stream: string): void => {
  ws.data.streams.add(stream);
  addConnectionIdToIndex(connectionIdsByStream, stream, ws.data.connectionId);
};

export const unsubscribeFromStream = (ws: WSSocket, stream: string): void => {
  ws.data.streams.delete(stream);
  ws.data.heldAppends.delete(stream);
  ws.data.pausedDelivery?.missedStreams.delete(stream);
  if (!ws.data.streams.size && !ws.data.channels.size) ws.data.pausedDelivery = undefined;
  removeConnectionIdFromIndex(connectionIdsByStream, stream, ws.data.connectionId);
};
