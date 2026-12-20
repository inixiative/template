/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses none
 */
import {
  connectionIdsByChannel,
  connectionIdsByStream,
  connectionsById,
  removeConnection,
} from '#/ws/registry';
import type { WSOutbound, WSSocket } from '#/ws/types';

// Bun returns 0 for a dropped frame; closing makes the client reconnect and resync instead of drift.
export const sendFrame = (ws: WSSocket, message: string): void => {
  if (ws.send(message) !== 0) return;
  if (ws.readyState === WebSocket.OPEN) ws.close(1013, 'frame dropped');
  removeConnection(ws);
};

const sendOrEvict = (ws: WSSocket, message: string): void => {
  if (ws.readyState === WebSocket.OPEN) sendFrame(ws, message);
  else removeConnection(ws);
};

// Iterates a copy: evicting a dead socket mutates the very index being delivered to.
const deliver = (connectionIds: Set<string>, send: (ws: WSSocket) => void): void => {
  for (const id of [...connectionIds]) {
    const ws = connectionsById.get(id);
    if (!ws) {
      connectionIds.delete(id);
      continue;
    }
    send(ws);
  }
};

export const sendTo = (ws: WSSocket, event: WSOutbound): void => {
  sendFrame(ws, JSON.stringify(event));
};

export const sendToChannelLocal = (channel: string, event: WSOutbound): void => {
  const ids = connectionIdsByChannel.get(channel);
  if (!ids) return;
  const message = JSON.stringify(event);
  deliver(ids, (ws) => {
    if (ws.data.pausedDelivery) ws.data.pausedDelivery.missedChannels.add(channel);
    else sendOrEvict(ws, message);
  });
};

// `messageFor` answers null for a holder the append is not addressed to.
export const sendToStreamLocal = (
  stream: string,
  messageFor: (ws: WSSocket) => string | null,
): void => {
  const ids = connectionIdsByStream.get(stream);
  if (!ids) return;
  deliver(ids, (ws) => {
    const message = messageFor(ws);
    if (message === null) return;
    const held = ws.data.heldAppends.get(stream);
    if (held) held.push(message);
    else if (ws.data.pausedDelivery) ws.data.pausedDelivery.missedStreams.add(stream);
    else sendOrEvict(ws, message);
  });
};

export const broadcastLocal = (event: WSOutbound): void => {
  const message = JSON.stringify(event);
  deliver(new Set(connectionsById.keys()), (ws) => sendOrEvict(ws, message));
};
