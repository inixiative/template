/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:errors
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { makeError } from '#/lib/errors';
import { billingOwnerWhere } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';

export const deleteBillingAccount = (billingAccount: BillingAccount): Promise<BillingAccount> =>
  withBillingOwnerLock(billingAccount, () =>
    db.txn(async () => {
      const [current] = await db.findForUpdate<BillingAccount>('BillingAccount', {
        id: billingAccount.id,
      });
      if (!current) throw makeError({ status: 404, message: 'Billing account not found' });

      const sibling =
        current.isDefault &&
        (await db.billingAccount.findFirst({
          where: { ...billingOwnerWhere(current), id: { not: current.id } },
        }));
      if (sibling)
        throw makeError({
          status: 422,
          message:
            'Cannot delete the default billing account while other accounts exist; promote another default first',
        });

      return db.billingAccount.update({
        where: { id: current.id },
        data: { deletedAt: new Date() },
      });
    }),
  );
