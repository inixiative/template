import {
  type ContactCreatedPayload,
  contactCreated,
} from '#/appEvents/handlers/contact/contactCreated';
import {
  type ContactDeletedPayload,
  contactDeleted,
} from '#/appEvents/handlers/contact/contactDeleted';
import {
  type ContactUpdatedPayload,
  contactUpdated,
} from '#/appEvents/handlers/contact/contactUpdated';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type ContactAppEventPayloads = {
  'contact.created': ContactCreatedPayload;
  'contact.updated': ContactUpdatedPayload;
  'contact.deleted': ContactDeletedPayload;
};

export const contactAppEventNames = {
  contactCreated: 'contact.created',
  contactUpdated: 'contact.updated',
  contactDeleted: 'contact.deleted',
} as const;

export const contactAppEventHandlers: Record<keyof ContactAppEventPayloads, AppEventHandlerFn> = {
  'contact.created': contactCreated,
  'contact.updated': contactUpdated,
  'contact.deleted': contactDeleted,
};
