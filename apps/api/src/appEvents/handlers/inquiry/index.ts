import { InquiryStatus, InquiryType } from '@template/db/generated/client/enums';
import { refetchQueryEvent, WS_CHANNELS } from '@template/shared/ws';
import { upperFirst } from 'lodash-es';
import { inviteOrganizationUserSentAdditions } from '#/appEvents/handlers/inquiry/inviteOrganizationUserSent';
import { type AppEventHandlerFn, makeAppEvent } from '#/appEvents/makeAppEvent';
import type { AppEventHandlerDefinition, WSHandoff } from '#/appEvents/types';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export const INQUIRY_LIFECYCLE_STATUSES = [
  InquiryStatus.sent,
  InquiryStatus.approved,
  InquiryStatus.denied,
  InquiryStatus.changesRequested,
  InquiryStatus.canceled,
] as const;

export type InquiryLifecycleStatus = (typeof INQUIRY_LIFECYCLE_STATUSES)[number];

type _AssertAllNonDraftStatusesCovered =
  Exclude<Exclude<InquiryStatus, 'draft'>, InquiryLifecycleStatus> extends never ? true : never;
const _assertAllNonDraftStatusesCovered: _AssertAllNonDraftStatusesCovered = true;
void _assertAllNonDraftStatusesCovered;

export type InquiryAppEventName = `${InquiryType}.${InquiryLifecycleStatus}`;
export type InquiryAppEventPayloads = Record<InquiryAppEventName, InquiryWithIncludes>;

type InquiryAppEventNameMap = {
  [K in InquiryAppEventName as K extends `${infer T}.${infer S}`
    ? `${T}${Capitalize<S>}`
    : never]: K;
};

const inquiryRefetchHandoff = (inquiryId: string): WSHandoff => ({
  kind: 'channels',
  target: { channels: [WS_CHANNELS.inquiryRead.name(inquiryId)] },
  message: { data: refetchQueryEvent({ _id: 'inquiryRead', path: { id: inquiryId } }) },
});

const defaultInquiryAppEvent = makeAppEvent<InquiryWithIncludes>({
  websocket: (inquiry) => [inquiryRefetchHandoff(inquiry.id)],
});

const inquiryAppEventAdditions: Partial<
  Record<InquiryAppEventName, AppEventHandlerDefinition<InquiryWithIncludes>>
> = {
  'inviteOrganizationUser.sent': inviteOrganizationUserSentAdditions,
};

const composeInquiryAppEvent = (
  additions?: AppEventHandlerDefinition<InquiryWithIncludes>,
): AppEventHandlerFn => {
  if (!additions) return defaultInquiryAppEvent;
  const { websocket: extraWebsocket, ...rest } = additions;
  return makeAppEvent<InquiryWithIncludes>({
    ...rest,
    websocket: (inquiry) => [
      inquiryRefetchHandoff(inquiry.id),
      ...(extraWebsocket?.(inquiry) ?? []),
    ],
  });
};

export const inquiryAppEventNames = Object.fromEntries(
  Object.values(InquiryType).flatMap((type) =>
    INQUIRY_LIFECYCLE_STATUSES.map((status) => [
      `${type}${upperFirst(status)}`,
      `${type}.${status}`,
    ]),
  ),
) as InquiryAppEventNameMap;

export const inquiryAppEventHandlers = Object.fromEntries(
  Object.values(InquiryType).flatMap((type) =>
    INQUIRY_LIFECYCLE_STATUSES.map((status) => {
      const name: InquiryAppEventName = `${type}.${status}`;
      return [name, composeInquiryAppEvent(inquiryAppEventAdditions[name])];
    }),
  ),
) as Record<InquiryAppEventName, AppEventHandlerFn>;
