/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, infrastructure:billing
 */
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import type { BillingAccountSharing } from '@template/db/generated/client/enums';
import { normalizeEmail } from '@template/shared/utils/normalizeEmail';
import { defaultBillingClient } from '#/lib/billing';
import {
  type BillingOwner,
  billingOwnerWhere,
} from '#/modules/billingAccount/lib/billingOwnerWhere';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';
import { validateBillingOwnerAllowed } from '#/modules/billingAccount/validations/validateBillingOwnerAllowed';

export type CreateBillingAccountInput = {
  name: string;
  billingEmail: string;
  isDefault?: boolean;
  sharing?: BillingAccountSharing;
};

export const createBillingAccount = async (
  owner: BillingOwner,
  input: CreateBillingAccountInput,
): Promise<BillingAccount> => {
  await validateBillingOwnerAllowed(owner);
  const ownerWhere = billingOwnerWhere(owner);

  return withBillingOwnerLock(owner, () =>
    db.txn(async () => {
      const currentDefault = await db.billingAccount.findFirst({
        where: { ...ownerWhere, isDefault: true },
      });
      const isDefault = !currentDefault || input.isDefault === true;
      if (currentDefault && isDefault)
        await db.billingAccount.update({
          where: { id: currentDefault.id },
          data: { isDefault: false },
        });

      return db.billingAccount.create({
        data: {
          ...input,
          ...ownerWhere,
          billingEmail: normalizeEmail(input.billingEmail),
          isDefault,
          provider: defaultBillingClient.provider,
        },
      });
    }),
  );
};
