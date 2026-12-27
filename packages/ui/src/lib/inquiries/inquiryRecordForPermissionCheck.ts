/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { HydratedRecord } from '@template/db';
import type { InquiryParty } from '@template/permissions/rebac/inquiryResourcePermission';
import type { InquiryItem } from '@template/sdk';

export type CheckableInquiry = Pick<InquiryItem, 'type' | 'sourceModel' | 'targetModel'> & {
  content?: unknown;
};

type Ref = { id: string };
export type InquiryPartyContext = {
  user?: Ref;
  organization?: Ref;
  space?: Ref & { organization?: Ref };
};

export const inquiryRecordForPermissionCheck = (
  inquiry: CheckableInquiry,
  party: InquiryParty,
  { user, organization, space }: InquiryPartyContext,
): HydratedRecord => {
  const contextFill =
    party === 'source'
      ? { sourceUser: user, sourceOrganization: organization, sourceSpace: space }
      : { targetUser: user, targetOrganization: organization, targetSpace: space };
  return { ...contextFill, ...inquiry } as unknown as HydratedRecord;
};
