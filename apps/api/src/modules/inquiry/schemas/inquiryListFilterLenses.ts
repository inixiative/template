/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { labelledId, lensFor } from '@template/db/lens';
import { labelledIntegration } from '#/modules/integration/schemas/integrationSchemas';

const party = labelledId();

export const inquiryPartyRelations = {
  sourceUser: party,
  sourceOrganization: party,
  sourceSpace: party,
  sourceIntegration: labelledIntegration,
  sourceToken: party,
  sourceProject: party,
  targetUser: party,
  targetOrganization: party,
  targetSpace: party,
  targetIntegration: labelledIntegration,
  targetToken: party,
  targetProject: party,
} satisfies ModelNarrowing['relations'];

export const inquirySentListFilterLens: LensNarrowing = {
  parent: lensFor('Inquiry'),
  root: {
    picks: ['type', 'status', 'sourceModel', 'targetModel', 'expiresAt'],
    relations: inquiryPartyRelations,
  },
};

export const inquiryReceivedListFilterLens: LensNarrowing = {
  parent: inquirySentListFilterLens,
  root: { enumOmits: { status: [InquiryStatus.draft, InquiryStatus.canceled] } },
};
