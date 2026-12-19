/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses none
 */
import { isEqual } from 'lodash-es';
import type { WSHeaders } from '#/ws/probe';
import { unsubscribeFromStream } from '#/ws/streamSubscriptions';
import { unsubscribeFromChannel } from '#/ws/subscriptions';
import type { WSSocket } from '#/ws/types';

// Grants were authorized under the previous credential, so any change of user or credential drops them.
export const setSocketIdentityAndDropSubscriptionsOnChange = (
  ws: WSSocket,
  userId: string | null,
  headers: WSHeaders,
): void => {
  const unchanged = ws.data.userId === userId && isEqual(ws.data.headers, headers);
  ws.data.headers = headers;
  if (unchanged) return;
  for (const channel of [...ws.data.channels]) unsubscribeFromChannel(ws, channel);
  for (const stream of [...ws.data.streams]) unsubscribeFromStream(ws, stream);
  ws.data.paused = undefined;
  ws.data.userId = userId;
};

export const canActForAnyUser = (ws: WSSocket, userIds: ReadonlySet<string>): boolean => {
  const { userId, headers } = ws.data;
  return userId
    ? userIds.has(userId) || Boolean(headers['x-spoof-user-email'])
    : Boolean(headers.authorization);
};
