/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { labelledId, lensFor } from '@template/db/lens';

export const communicationLogListFilterLens: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  root: {
    omits: ['renderIssues'],
    relations: {
      emailTemplate: labelledId(),
      componentVersions: {
        picks: ['slug'],
        relations: {
          emailComponent: labelledId('slug'),
        },
      },
    },
  },
};
