/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:billing, primitive:errors
 */
import type { BillingAccount } from '@template/db/generated/client/client';
import { billingClientForProvider, type CreatePortalSessionResult } from '#/lib/billing';
import { makeError } from '#/lib/errors';

export const createBillingPortalSession = async (
  billingAccount: BillingAccount,
  returnUrl: string,
): Promise<CreatePortalSessionResult> => {
  if (!billingAccount.externalCustomerId)
    throw makeError({
      status: 422,
      message: 'Complete payment setup before opening the billing portal',
    });
  return billingClientForProvider(billingAccount.provider).createPortalSession({
    billingAccountId: billingAccount.id,
    returnUrl,
  });
};
