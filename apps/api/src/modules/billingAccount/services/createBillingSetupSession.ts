/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, infrastructure:billing
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { billingClientForProvider, type CreateSetupSessionResult } from '#/lib/billing';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';
import { validateBillingOwnerAllowed } from '#/modules/billingAccount/validations/validateBillingOwnerAllowed';

const ensureExternalCustomer = (billingAccount: BillingAccount): Promise<void> =>
  withBillingOwnerLock(billingAccount, async () => {
    const { id, name, billingEmail, provider, externalCustomerId } =
      await db.billingAccount.findUniqueOrThrow({ where: { id: billingAccount.id } });
    if (externalCustomerId) return;

    const customer = await billingClientForProvider(provider).ensureCustomer({
      billingAccountId: id,
      name,
      billingEmail,
    });
    await db.billingAccount.update({ where: { id }, data: customer });
  });

export const createBillingSetupSession = async (
  billingAccount: BillingAccount,
  { successUrl, returnUrl }: { successUrl: string; returnUrl: string },
): Promise<CreateSetupSessionResult> => {
  await validateBillingOwnerAllowed(billingAccount);
  await ensureExternalCustomer(billingAccount);
  return billingClientForProvider(billingAccount.provider).createSetupSession({
    billingAccountId: billingAccount.id,
    successUrl,
    returnUrl,
  });
};
