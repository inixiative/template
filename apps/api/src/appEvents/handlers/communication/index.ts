import {
  type CommunicationOutcomeRecordedPayload,
  communicationOutcomeRecorded,
} from '#/appEvents/handlers/communication/communicationOutcomeRecorded';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type CommunicationAppEventPayloads = {
  'communication.outcomeRecorded': CommunicationOutcomeRecordedPayload;
};

export const communicationAppEventNames = {
  communicationOutcomeRecorded: 'communication.outcomeRecorded',
} as const;

export const communicationAppEventHandlers: Record<
  keyof CommunicationAppEventPayloads,
  AppEventHandlerFn
> = {
  'communication.outcomeRecorded': communicationOutcomeRecorded,
};
