/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerRef } from '@template/email/render/owner';

export const emailOwnerOfOrganization = (organization: { id: string }): EmailOwnerRef => ({
  ownerModel: 'Organization',
  organizationId: organization.id,
});
