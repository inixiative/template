/**
 * @atlas
 * @kind validator
 * @partOf feature:billing
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { isBillingOwnerAllowed } from '#/modules/billingAccount/services/isBillingOwnerAllowed';

export const validateBillingOwnerAllowed = async (owner: BillingOwner): Promise<void> => {
  if (await isBillingOwnerAllowed(owner)) return;
  throw makeError({
    status: 403,
    message: `${owner.ownerModel} billing is not enabled by parent settings`,
  });
};
