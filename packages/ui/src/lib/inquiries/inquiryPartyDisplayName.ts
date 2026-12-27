/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryParty } from '@template/permissions/rebac/inquiryResourcePermission';
import type { InquiryItem } from '@template/sdk';

type InquiryParties = Pick<
  InquiryItem,
  | 'sourceModel'
  | 'sourceUser'
  | 'sourceOrganization'
  | 'sourceSpace'
  | 'targetModel'
  | 'targetUser'
  | 'targetOrganization'
  | 'targetSpace'
> &
  Partial<Pick<InquiryItem, 'targetToken' | 'targetIntegration'>>;

export const inquiryPartyDisplayName = (inquiry: InquiryParties, party: InquiryParty): string => {
  if (party === 'source') {
    if (inquiry.sourceUser) return inquiry.sourceUser.name || inquiry.sourceUser.email;
    return inquiry.sourceSpace?.name ?? inquiry.sourceOrganization?.name ?? inquiry.sourceModel;
  }
  if (inquiry.targetToken) return inquiry.targetToken.name;
  if (inquiry.targetIntegration) return inquiry.targetIntegration.name;
  const tenant = inquiry.targetSpace?.name ?? inquiry.targetOrganization?.name;
  if (!inquiry.targetUser) return tenant ?? inquiry.targetModel;
  const person = inquiry.targetUser.name || inquiry.targetUser.email;
  return tenant ? `${person} · ${tenant}` : person;
};
