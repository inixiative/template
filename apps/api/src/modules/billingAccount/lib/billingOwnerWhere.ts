/**
 * @atlas
 * @kind utils
 * @partOf feature:billing
 * @uses infrastructure:prisma
 */
import { polymorphicKeyColumns } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { pick } from 'es-toolkit';

export type BillingOwner = Pick<
  BillingAccount,
  'ownerModel' | 'userId' | 'organizationId' | 'spaceId'
>;

type BillingOwnerColumn = 'userId' | 'organizationId' | 'spaceId';

export const billingOwnerWhere = (owner: BillingOwner) => ({
  ownerModel: owner.ownerModel,
  ...pick(
    owner,
    polymorphicKeyColumns('BillingAccount', 'ownerModel', owner.ownerModel) as BillingOwnerColumn[],
  ),
});
