import { type SpaceDeletedPayload, spaceDeleted } from '#/appEvents/handlers/space/spaceDeleted';
import { type SpaceUpdatedPayload, spaceUpdated } from '#/appEvents/handlers/space/spaceUpdated';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type SpaceAppEventPayloads = {
  'space.updated': SpaceUpdatedPayload;
  'space.deleted': SpaceDeletedPayload;
};

export const spaceAppEventNames = {
  spaceUpdated: 'space.updated',
  spaceDeleted: 'space.deleted',
} as const;

export const spaceAppEventHandlers: Record<keyof SpaceAppEventPayloads, AppEventHandlerFn> = {
  'space.updated': spaceUpdated,
  'space.deleted': spaceDeleted,
};
