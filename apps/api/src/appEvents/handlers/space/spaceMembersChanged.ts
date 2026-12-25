/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses primitive:websockets
 */
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { makeAppEvent } from '#/appEvents/makeAppEvent';

export type SpaceMembersChangedPayload = { spaceId: string };

export const spaceMembersChanged = makeAppEvent<SpaceMembersChangedPayload>({
  websocket: ({ spaceId }) => [
    {
      kind: 'channels',
      target: { channels: [WS_CHANNELS.spaceReadManySpaceUsers.name(spaceId)] },
      message: {
        data: refetchQueryEvent({ _id: 'spaceReadManySpaceUsers', path: { id: spaceId } }),
      },
    },
  ],
});
