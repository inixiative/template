/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses primitive:shared
 */

import { canActForAnyUser } from '#/ws/identity';
import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';

export const interruptSubscriptions = (userIds: string[] | null): void => {
  const affectedUserIds = userIds && new Set(userIds);
  for (const ws of connectionsById.values()) {
    const { channels, streams, heldAppends } = ws.data;
    if (affectedUserIds && !canActForAnyUser(ws, affectedUserIds)) continue;
    ws.data.accessChangeCount++;
    for (const stream of [...streams]) {
      if (heldAppends.has(stream)) rejectDataStream(ws, stream, 'retryable');
      else resyncDataStream(ws, stream);
    }
    for (const channel of [...channels]) rejectChannel(ws, channel, 'retryable');
  }
};
