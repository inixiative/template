/**
 * @atlas
 * @kind utils
 * @partOf primitive:websockets
 * @uses none
 */
import type { WSSocket } from '#/ws/types';

export const canActForAnyUser = (ws: WSSocket, userIds: ReadonlySet<string>): boolean => {
  const { userId, headers } = ws.data;
  return userId
    ? userIds.has(userId) || Boolean(headers['x-spoof-user-email'])
    : Object.keys(headers).length > 0;
};
