/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { idLabelledByName, lensFor } from '@template/db/lens';

export const inquirySentListFilterLens: LensNarrowing = {
  parent: lensFor('Inquiry'),
  root: {
    picks: ['type', 'status', 'sourceModel', 'targetModel', 'expiresAt'],
    relations: {
      sourceUser: idLabelledByName,
      sourceOrganization: idLabelledByName,
      sourceSpace: idLabelledByName,
      targetUser: idLabelledByName,
      targetOrganization: idLabelledByName,
      targetSpace: idLabelledByName,
    },
  },
};

export const inquiryReceivedListFilterLens: LensNarrowing = {
  parent: inquirySentListFilterLens,
  root: { enumOmits: { status: [InquiryStatus.draft, InquiryStatus.canceled] } },
};
