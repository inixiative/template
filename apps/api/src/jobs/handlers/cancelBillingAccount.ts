/**
 * @atlas
 * @kind handler
 * @partOf primitive:jobs
 * @uses infrastructure:billing
 */
import type { BillingProvider } from '@template/db/generated/client/enums';
import type { JobHandler } from '#/jobs/types';
import { billingClientForProvider } from '#/lib/billing';

export type CancelBillingAccountPayload = {
  billingAccountId: string;
  provider: BillingProvider;
  externalSubscriptionId: string | null;
};

export const cancelBillingAccount: JobHandler<CancelBillingAccountPayload> = (
  _ctx,
  { provider, ...input },
) => billingClientForProvider(provider).cancelBillingAccount(input);
