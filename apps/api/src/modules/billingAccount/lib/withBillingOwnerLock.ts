/**
 * @atlas
 * @kind utils
 * @partOf feature:billing, mutex
 * @uses infrastructure:prisma
 */
import { polymorphicOwnerIdentity } from '@template/db';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';

export const withBillingOwnerLock = <T>(owner: BillingOwner, fn: () => Promise<T>): Promise<T> =>
  withOwnerLock(polymorphicOwnerIdentity('BillingAccount', owner), 'billing', fn);
