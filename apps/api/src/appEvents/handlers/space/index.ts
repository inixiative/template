import { type SpaceDeletedPayload, spaceDeleted } from '#/appEvents/handlers/space/spaceDeleted';
import {
  type SpaceMembersChangedPayload,
  spaceMembersChanged,
} from '#/appEvents/handlers/space/spaceMembersChanged';
import { type SpaceUpdatedPayload, spaceUpdated } from '#/appEvents/handlers/space/spaceUpdated';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type SpaceAppEventPayloads = {
  'space.updated': SpaceUpdatedPayload;
  'space.deleted': SpaceDeletedPayload;
  'space.membersChanged': SpaceMembersChangedPayload;
};

export const spaceAppEventNames = {
  spaceUpdated: 'space.updated',
  spaceDeleted: 'space.deleted',
  spaceMembersChanged: 'space.membersChanged',
} as const;

export const spaceAppEventHandlers: Record<keyof SpaceAppEventPayloads, AppEventHandlerFn> = {
  'space.updated': spaceUpdated,
  'space.deleted': spaceDeleted,
  'space.membersChanged': spaceMembersChanged,
};
