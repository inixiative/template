/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses primitive:shared
 */

import { SPOOF_USER_EMAIL_HEADER } from '#/middleware/auth/spoofMiddleware';
import { reauthorizeOpenSubscriptions } from '#/ws/reauthorizeOpenSubscriptions';
import { connectionsById } from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
import type { WSSocket } from '#/ws/types';

const isSocketAffectedByUserAccessChange = (
  ws: WSSocket,
  affectedUserIds: ReadonlySet<string>,
): boolean => {
  const { userId, headers } = ws.data;
  return userId
    ? affectedUserIds.has(userId) || Boolean(headers[SPOOF_USER_EMAIL_HEADER])
    : Object.keys(headers).length > 0;
};

export const pauseAndReauthorizeSubscriptions = (
  affectedUserIds: string[] | null,
  hasMissedEvents = false,
): void => {
  const affectedUserIdSet = affectedUserIds && new Set(affectedUserIds);
  const affectedSockets: WSSocket[] = [];
  for (const ws of connectionsById.values()) {
    const { channels, streams, heldAppends } = ws.data;
    if (affectedUserIdSet && !isSocketAffectedByUserAccessChange(ws, affectedUserIdSet)) continue;
    ws.data.accessChangeCount++;
    for (const stream of heldAppends.keys()) rejectDataStream(ws, stream, 'retryable');
    if (hasMissedEvents) for (const stream of streams) resyncDataStream(ws, stream);
    if (!streams.size && !channels.size) continue;
    ws.data.pausedDelivery ??= { missedStreams: new Set(), missedChannels: new Set() };
    if (hasMissedEvents)
      for (const channel of channels) ws.data.pausedDelivery.missedChannels.add(channel);
    affectedSockets.push(ws);
  }
  void reauthorizeOpenSubscriptions(affectedSockets);
};
