/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { polymorphicKeyColumns } from '@template/db';
import type { EmailOwnerRef } from '@template/email/render/owner';

export const emailOwnerLockKey = (
  owner: EmailOwnerRef,
): { ownerModel: string; ownerId: string } => {
  const ids = polymorphicKeyColumns('EmailTemplate', 'ownerModel', owner.ownerModel)
    .map((column) => owner[column as keyof EmailOwnerRef])
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  return {
    ownerModel: owner.ownerModel,
    ownerId: ids.length ? ids.join(':') : owner.ownerModel,
  };
};
