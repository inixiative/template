import {
  type BillingAccountStatusChangedPayload,
  billingAccountStatusChanged,
} from '#/appEvents/handlers/billingAccount/billingAccountStatusChanged';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type BillingAccountAppEventPayloads = {
  'billingAccount.statusChanged': BillingAccountStatusChangedPayload;
};

export const billingAccountAppEventNames = {
  billingAccountStatusChanged: 'billingAccount.statusChanged',
} as const;

export const billingAccountAppEventHandlers: Record<
  keyof BillingAccountAppEventPayloads,
  AppEventHandlerFn
> = {
  'billingAccount.statusChanged': billingAccountStatusChanged,
};
