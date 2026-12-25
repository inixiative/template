/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, infrastructure:billing
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { billingClientForProvider } from '#/lib/billing';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';

/**
 * Copies the provider's current state onto the account. The state is always fetched, inside the
 * owner's lock, so webhooks may arrive late, twice or out of order.
 */
export const syncBillingAccount = async (
  billingAccount: BillingAccount,
): Promise<BillingAccount> => {
  const { id, provider, externalCustomerId } = billingAccount;
  if (!externalCustomerId) return billingAccount;

  return withBillingOwnerLock(billingAccount, async () => {
    const { paymentMethod, ...state } = await billingClientForProvider(
      provider,
    ).fetchBillingAccountState({ billingAccountId: id });

    // why: matching no row is how a sync loses to a delete that finished while it waited
    const [synced] = await db.billingAccount.updateManyAndReturn({
      where: { id },
      data: {
        ...state,
        paymentMethodType: paymentMethod?.type ?? null,
        paymentMethodBrand: paymentMethod?.brand ?? null,
        paymentMethodLast4: paymentMethod?.last4 ?? null,
        paymentMethodExpMonth: paymentMethod?.expMonth ?? null,
        paymentMethodExpYear: paymentMethod?.expYear ?? null,
      },
    });
    return synced ?? billingAccount;
  });
};
