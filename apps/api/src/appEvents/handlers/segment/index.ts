import {
  type SegmentCreatedPayload,
  segmentCreated,
} from '#/appEvents/handlers/segment/segmentCreated';
import {
  type SegmentDeletedPayload,
  segmentDeleted,
} from '#/appEvents/handlers/segment/segmentDeleted';
import {
  type SegmentMembersAddedPayload,
  segmentMembersAdded,
} from '#/appEvents/handlers/segment/segmentMembersAdded';
import {
  type SegmentMembersRemovedPayload,
  segmentMembersRemoved,
} from '#/appEvents/handlers/segment/segmentMembersRemoved';
import {
  type SegmentUpdatedPayload,
  segmentUpdated,
} from '#/appEvents/handlers/segment/segmentUpdated';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type SegmentAppEventPayloads = {
  'segment.created': SegmentCreatedPayload;
  'segment.updated': SegmentUpdatedPayload;
  'segment.deleted': SegmentDeletedPayload;
  'segment.membersAdded': SegmentMembersAddedPayload;
  'segment.membersRemoved': SegmentMembersRemovedPayload;
};

export const segmentAppEventNames = {
  segmentCreated: 'segment.created',
  segmentUpdated: 'segment.updated',
  segmentDeleted: 'segment.deleted',
  segmentMembersAdded: 'segment.membersAdded',
  segmentMembersRemoved: 'segment.membersRemoved',
} as const;

export const segmentAppEventHandlers: Record<keyof SegmentAppEventPayloads, AppEventHandlerFn> = {
  'segment.created': segmentCreated,
  'segment.updated': segmentUpdated,
  'segment.deleted': segmentDeleted,
  'segment.membersAdded': segmentMembersAdded,
  'segment.membersRemoved': segmentMembersRemoved,
};
