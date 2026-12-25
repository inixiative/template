/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses infrastructure:billing
 */
import type { BillingAccount } from '@template/db/generated/client/client';
import type { BillingAccountStatus } from '@template/db/generated/client/enums';
import { makeAppEvent } from '#/appEvents/makeAppEvent';

export type BillingAccountStatusChangedPayload = {
  billingAccount: BillingAccount;
  previousStatus: BillingAccountStatus;
};

export const billingAccountStatusChanged = makeAppEvent<BillingAccountStatusChangedPayload>({});
