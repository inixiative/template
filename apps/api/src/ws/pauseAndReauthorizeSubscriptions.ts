/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses primitive:shared
 */

import { canActForAnyUser } from '#/ws/canActForAnyUser';
import { reauthorizeOpenSubscriptions } from '#/ws/reauthorizeOpenSubscriptions';
import { connectionsById } from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
import type { WSSocket } from '#/ws/types';

export const pauseAndReauthorizeSubscriptions = (
  userIds: string[] | null,
  hasMissedEvents = false,
): void => {
  const affectedUserIds = userIds && new Set(userIds);
  const affected: WSSocket[] = [];
  for (const ws of connectionsById.values()) {
    const { channels, streams, heldAppends } = ws.data;
    if (affectedUserIds && !canActForAnyUser(ws, affectedUserIds)) continue;
    ws.data.accessChangeCount++;
    for (const stream of heldAppends.keys()) rejectDataStream(ws, stream, 'retryable');
    if (hasMissedEvents) for (const stream of streams) resyncDataStream(ws, stream);
    if (!streams.size && !channels.size) {
      ws.data.paused = undefined;
      continue;
    }
    ws.data.paused ??= { missedStreams: new Set(), missedChannels: new Set() };
    if (hasMissedEvents) for (const channel of channels) ws.data.paused.missedChannels.add(channel);
    affected.push(ws);
  }
  void reauthorizeOpenSubscriptions(affected);
};
