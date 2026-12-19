/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses none
 */
import { LogScope, log } from '@template/shared/logger';
import { WS_MAX_PENDING_FRAMES } from '@template/shared/ws';
import { projectStreamAppend } from '#/ws/projectStreamAppend';
import {
  connectionIdsByChannel,
  connectionIdsByStream,
  connectionsById,
  removeConnection,
} from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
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
    if (ws.data.paused) ws.data.paused.missedChannels.add(channel);
    else sendOrEvict(ws, message);
  });
};

const sendProjectedAppend = (ws: WSSocket, stream: string, message: string): void => {
  if (ws.data.queue.size() >= WS_MAX_PENDING_FRAMES) {
    resyncDataStream(ws, stream);
    return;
  }
  const { accessChangeCount } = ws.data;
  void ws.data.queue.run(async () => {
    const project = ws.data.projectedStreams.get(stream);
    if (!project || !connectionsById.has(ws.data.connectionId)) return;
    const canSend = () => {
      if (!connectionsById.has(ws.data.connectionId) || !ws.data.streams.has(stream)) return false;
      if (accessChangeCount === ws.data.accessChangeCount) return true;
      ws.data.paused?.missedStreams.add(stream);
      return false;
    };
    if (!canSend()) return;
    let frame: string | null;
    try {
      frame = await projectStreamAppend(project, message);
    } catch (error) {
      log.error('Failed to project a WebSocket append', LogScope.ws, error);
      if (canSend()) rejectDataStream(ws, stream, 'retryable');
      return;
    }
    if (!canSend()) return;
    if (frame) sendOrEvict(ws, frame);
    else resyncDataStream(ws, stream);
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
    else if (ws.data.paused) ws.data.paused.missedStreams.add(stream);
    else if (ws.data.projectedStreams.has(stream)) sendProjectedAppend(ws, stream, message);
    else sendOrEvict(ws, message);
  });
};

export const broadcastLocal = (event: WSOutbound): void => {
  const message = JSON.stringify(event);
  deliver(new Set(connectionsById.keys()), (ws) => sendOrEvict(ws, message));
};
