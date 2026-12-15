import { type TagDeletedPayload, tagDeleted } from '#/appEvents/handlers/tag/tagDeleted';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type TagAppEventPayloads = {
  'tag.deleted': TagDeletedPayload;
};

export const tagEventNames = {
  tagDeleted: 'tag.deleted',
} as const;

export const tagEventHandlers: Record<keyof TagAppEventPayloads, AppEventHandlerFn> = {
  'tag.deleted': tagDeleted,
};
