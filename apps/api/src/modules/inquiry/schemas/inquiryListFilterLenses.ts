/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { labelledId, lensFor } from '@template/db/lens';

const searchableByName = labelledId();
// why: every name shown is joined again for each word searched; showing all 14 took seconds.
const pickableByName: ModelNarrowing = { ...searchableByName, picks: ['id'] };
const pickableIntegration: ModelNarrowing = {
  ...pickableByName,
  relations: { integrationFamily: pickableByName },
};

export const inquiryPartyRelations = {
  sourceUser: searchableByName,
  sourceOrganization: searchableByName,
  sourceSpace: searchableByName,
  sourceIntegration: pickableIntegration,
  sourceToken: pickableByName,
  sourceProject: pickableByName,
  targetUser: searchableByName,
  targetOrganization: searchableByName,
  targetSpace: searchableByName,
  targetIntegration: pickableIntegration,
  targetToken: pickableByName,
  targetProject: pickableByName,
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
