/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerRef } from '@template/email/render/owner';

export const emailOwnerOfSpace = (space: {
  id: string;
  organizationId: string;
}): EmailOwnerRef => ({
  ownerModel: 'Space',
  organizationId: space.organizationId,
  spaceId: space.id,
});
