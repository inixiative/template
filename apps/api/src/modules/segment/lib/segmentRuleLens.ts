/**
 * @atlas
 * @kind config
 * @partOf feature:segment
 * @uses feature:customer
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { customerRelationshipLens } from '#/modules/customerRelationship/lib/lenses/customerRelationshipLens';

// why: one customer is included or excluded on their member row, never by naming them in the rule
export const segmentRuleLens: LensNarrowing = {
  parent: customerRelationshipLens,
  root: {
    omits: ['id'],
    relations: {
      customerUser: { omits: ['id'] },
      customerOrganization: { omits: ['id'] },
      customerSpace: { omits: ['id'] },
    },
  },
};
