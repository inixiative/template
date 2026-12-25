/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, infrastructure:billing, primitive:errors
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { normalizeEmail } from '@template/shared/utils/normalizeEmail';
import { billingClientForProvider } from '#/lib/billing';
import { makeError } from '#/lib/errors';
import { billingOwnerWhere } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';
import type { CreateBillingAccountInput } from '#/modules/billingAccount/schemas/billingAccountSchemas';

export const updateBillingAccount = (
  billingAccount: BillingAccount,
  { billingEmail, ...input }: Partial<CreateBillingAccountInput>,
): Promise<BillingAccount> =>
  withBillingOwnerLock(billingAccount, async () => {
    const current = await db.billingAccount.findUniqueOrThrow({ where: { id: billingAccount.id } });
    if (current.isDefault && input.isDefault === false)
      throw makeError({
        status: 422,
        message: 'Cannot unset the default billing account; make another account the default first',
      });

    const customer = {
      name: input.name,
      billingEmail: billingEmail === undefined ? undefined : normalizeEmail(billingEmail),
    };
    const { externalCustomerId } = current;
    const hasCustomerChanges = customer.name !== undefined || customer.billingEmail !== undefined;
    if (externalCustomerId && hasCustomerChanges)
      await billingClientForProvider(current.provider).updateCustomer({
        externalCustomerId,
        ...customer,
      });

    return db.txn(async () => {
      if (input.isDefault)
        await db.billingAccount.updateManyAndReturn({
          where: { ...billingOwnerWhere(current), isDefault: true, id: { not: current.id } },
          data: { isDefault: false },
        });
      return db.billingAccount.update({
        where: { id: current.id },
        data: { ...input, ...customer },
      });
    });
  });
