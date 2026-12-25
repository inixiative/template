/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { labelledId, lensFor } from '@template/db/lens';

const searchableParty = labelledId();
// why: every name shown is joined again for each word searched; showing all 14 took seconds.
const pickableParty: ModelNarrowing = { ...searchableParty, picks: ['id'] };
const pickableIntegration: ModelNarrowing = {
  ...pickableParty,
  relations: { integrationFamily: pickableParty },
};

export const inquiryPartyRelations = {
  sourceUser: searchableParty,
  sourceOrganization: searchableParty,
  sourceSpace: searchableParty,
  sourceIntegration: pickableIntegration,
  sourceToken: pickableParty,
  sourceProject: pickableParty,
  targetUser: searchableParty,
  targetOrganization: searchableParty,
  targetSpace: searchableParty,
  targetIntegration: pickableIntegration,
  targetToken: pickableParty,
  targetProject: pickableParty,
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
