/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerRef } from '@template/email/render/owner';

export const emailOwnerOfUser = (user: { id: string }): EmailOwnerRef => ({
  ownerModel: 'User',
  userId: user.id,
});
