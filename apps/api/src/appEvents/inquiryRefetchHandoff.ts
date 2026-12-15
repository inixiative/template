/**
 * @atlas
 * @kind utils
 * @partOf primitive:appEvents, feature:inquiry
 * @uses primitive:websockets
 */
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import type { WSChannelsHandoff } from '#/appEvents/types';

export const inquiryRefetchHandoff = (id: string): WSChannelsHandoff => ({
  kind: 'channels',
  target: { channels: [WS_CHANNELS.inquiryRead.name(id)] },
  message: { data: refetchQueryEvent({ _id: 'inquiryRead', path: { id } }) },
});
