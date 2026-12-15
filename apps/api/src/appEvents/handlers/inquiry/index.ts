import { InquiryType } from '@template/db/generated/client/enums';
import { inviteOrganizationUserSent } from '#/appEvents/handlers/inquiry/inviteOrganizationUserSent';
import { inquiryRefetchHandoff } from '#/appEvents/inquiryRefetchHandoff';
import { type AppEventHandlerFn, makeAppEvent } from '#/appEvents/makeAppEvent';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export const INQUIRY_EVENT_OUTCOMES = [
  'sent',
  'approved',
  'denied',
  'changesRequested',
  'canceled',
] as const;

export type InquiryEventOutcome = (typeof INQUIRY_EVENT_OUTCOMES)[number];
export type InquiryAppEventName = `${InquiryType}.${InquiryEventOutcome}`;
export type InquiryAppEventPayloads = Record<InquiryAppEventName, InquiryWithIncludes>;

type InquiryEventNameMap = {
  [K in InquiryAppEventName as K extends `${infer T}.${infer O}`
    ? `${T}${Capitalize<O>}`
    : never]: K;
};

const defaultInquiryAppEvent = makeAppEvent<InquiryWithIncludes>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});

const inquiryEventOverrides: Partial<Record<InquiryAppEventName, AppEventHandlerFn>> = {
  'inviteOrganizationUser.sent': inviteOrganizationUserSent,
};

const capitalize = (value: string) => `${value[0].toUpperCase()}${value.slice(1)}`;

export const inquiryEventNames = Object.fromEntries(
  Object.values(InquiryType).flatMap((type) =>
    INQUIRY_EVENT_OUTCOMES.map((outcome) => [
      `${type}${capitalize(outcome)}`,
      `${type}.${outcome}`,
    ]),
  ),
) as InquiryEventNameMap;

export const inquiryEventHandlers = Object.fromEntries(
  Object.values(InquiryType).flatMap((type) =>
    INQUIRY_EVENT_OUTCOMES.map((outcome) => {
      const name: InquiryAppEventName = `${type}.${outcome}`;
      return [name, inquiryEventOverrides[name] ?? defaultInquiryAppEvent];
    }),
  ),
) as Record<InquiryAppEventName, AppEventHandlerFn>;
