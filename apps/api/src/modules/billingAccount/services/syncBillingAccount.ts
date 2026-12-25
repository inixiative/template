/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, infrastructure:billing, primitive:appEvents
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { log } from '@template/shared/logger';
import { emitAppEvent } from '#/appEvents/emit';
import { billingClientForProvider } from '#/lib/billing';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';

/**
 * Copies the provider's current state onto the account. The state is always fetched, inside the
 * owner's lock, so webhooks may arrive late, twice or out of order.
 */
export const syncBillingAccount = async (
  billingAccount: BillingAccount,
): Promise<BillingAccount> => {
  if (!billingAccount.externalCustomerId) return billingAccount;

  return withBillingOwnerLock(billingAccount, async () => {
    const { paymentMethod, otherActiveSubscriptionIds, ...state } = await billingClientForProvider(
      billingAccount.provider,
    ).fetchBillingAccountState({ billingAccountId: billingAccount.id });

    if (otherActiveSubscriptionIds.length)
      log.warn(
        {
          billingAccountId: billingAccount.id,
          externalSubscriptionId: state.externalSubscriptionId,
          otherActiveSubscriptionIds,
        },
        'Billing account has more than one active subscription',
      );

    return db.txn(async () => {
      const [previous] = await db.findForUpdate<BillingAccount>('BillingAccount', {
        id: billingAccount.id,
      });
      if (!previous) return billingAccount;

      const synced = await db.billingAccount.update({
        where: { id: previous.id },
        data: {
          ...state,
          paymentMethodType: paymentMethod?.type ?? null,
          paymentMethodBrand: paymentMethod?.brand ?? null,
          paymentMethodLast4: paymentMethod?.last4 ?? null,
          paymentMethodExpMonth: paymentMethod?.expMonth ?? null,
          paymentMethodExpYear: paymentMethod?.expYear ?? null,
          lastSyncedAt: new Date(),
        },
      });
      if (synced.status !== previous.status)
        await emitAppEvent('billingAccount.statusChanged', {
          billingAccount: synced,
          previousStatus: previous.status,
        });
      return synced;
    });
  });
};
