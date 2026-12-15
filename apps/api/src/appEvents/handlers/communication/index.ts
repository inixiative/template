import {
  type CommunicationOutcomeRecordedPayload,
  communicationOutcomeRecorded,
} from '#/appEvents/handlers/communication/communicationOutcomeRecorded';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type CommunicationAppEventPayloads = {
  'communication.outcomeRecorded': CommunicationOutcomeRecordedPayload;
};

export const communicationEventNames = {
  communicationOutcomeRecorded: 'communication.outcomeRecorded',
} as const;

export const communicationEventHandlers: Record<
  keyof CommunicationAppEventPayloads,
  AppEventHandlerFn
> = {
  'communication.outcomeRecorded': communicationOutcomeRecorded,
};
