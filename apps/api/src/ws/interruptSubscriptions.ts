/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses primitive:shared
 */

import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';

export const interruptSubscriptions = (userIds: string[] | null): void => {
  const affected = userIds && new Set(userIds);
  for (const ws of connectionsById.values()) {
    const { userId, headers, channels, streams, heldAppends } = ws.data;
    if (affected && userId && !affected.has(userId) && !headers['x-spoof-user-email']) continue;
    ws.data.accessVersion++;
    for (const stream of [...streams]) {
      if (heldAppends.has(stream)) rejectDataStream(ws, stream, 'retryable');
      else resyncDataStream(ws, stream);
    }
    for (const channel of [...channels]) rejectChannel(ws, channel, 'retryable');
  }
};
