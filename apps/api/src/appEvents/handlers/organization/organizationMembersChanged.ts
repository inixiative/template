/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses primitive:websockets
 */
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { makeAppEvent } from '#/appEvents/makeAppEvent';

export type OrganizationMembersChangedPayload = { organizationId: string };

export const organizationMembersChanged = makeAppEvent<OrganizationMembersChangedPayload>({
  websocket: ({ organizationId }) => [
    {
      kind: 'channels',
      target: { channels: [WS_CHANNELS.organizationReadManyUsers.name(organizationId)] },
      message: {
        data: refetchQueryEvent({ _id: 'organizationReadManyUsers', path: { id: organizationId } }),
      },
    },
  ],
});
