import { type TagDeletedPayload, tagDeleted } from '#/appEvents/handlers/tag/tagDeleted';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type TagAppEventPayloads = {
  'tag.deleted': TagDeletedPayload;
};

export const tagAppEventNames = {
  tagDeleted: 'tag.deleted',
} as const;

export const tagAppEventHandlers: Record<keyof TagAppEventPayloads, AppEventHandlerFn> = {
  'tag.deleted': tagDeleted,
};
