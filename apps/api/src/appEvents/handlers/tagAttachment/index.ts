import {
  type TagAttachmentCreatedPayload,
  tagAttachmentCreated,
} from '#/appEvents/handlers/tagAttachment/tagAttachmentCreated';
import {
  type TagAttachmentDeletedPayload,
  tagAttachmentDeleted,
} from '#/appEvents/handlers/tagAttachment/tagAttachmentDeleted';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type TagAttachmentAppEventPayloads = {
  'tagAttachment.created': TagAttachmentCreatedPayload;
  'tagAttachment.deleted': TagAttachmentDeletedPayload;
};

export const tagAttachmentAppEventNames = {
  tagAttachmentCreated: 'tagAttachment.created',
  tagAttachmentDeleted: 'tagAttachment.deleted',
} as const;

export const tagAttachmentAppEventHandlers: Record<
  keyof TagAttachmentAppEventPayloads,
  AppEventHandlerFn
> = {
  'tagAttachment.created': tagAttachmentCreated,
  'tagAttachment.deleted': tagAttachmentDeleted,
};
