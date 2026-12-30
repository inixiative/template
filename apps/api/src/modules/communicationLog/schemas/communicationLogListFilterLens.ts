/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { lensFor } from '@template/db/lens';

export const communicationLogListFilterLens: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  root: {
    omits: ['renderIssues'],
    relations: {
      emailTemplate: { picks: ['slug', 'name'], sources: { slug: { label: 'name' } } },
      componentVersions: {
        picks: ['slug'],
        relations: {
          emailComponent: { picks: ['slug'], sources: { slug: true } },
        },
      },
    },
  },
};
