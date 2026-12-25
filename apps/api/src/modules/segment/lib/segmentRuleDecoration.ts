/**
 * @atlas
 * @kind config
 * @partOf feature:segment
 * @uses none
 */
import type { Decoration, FacetCondition } from '@inixiative/rules-builder';

type Quantifier = 'any' | 'none';

const personTagged = (arrayOperator: Quantifier): FacetCondition => ({
  field: 'customerUser.tagAttachments',
  arrayOperator,
  condition: { field: 'tag.id', operator: 'equals', variable: {} },
});

const personEmailed = (arrayOperator: Quantifier): FacetCondition => ({
  field: 'customerUser.communicationsReceived',
  arrayOperator,
  condition: {
    all: [
      { field: 'channel', operator: 'equals', value: 'email' },
      { field: 'status', operator: 'equals', value: 'sent' },
      { field: 'sentAt', dateOperator: 'within', variable: { default: { ago: { days: 30 } } } },
    ],
  },
});

const inSegment = (arrayOperator: Quantifier): FacetCondition => ({
  field: 'segmentMembers',
  arrayOperator,
  condition: { field: 'segment.id', operator: 'equals', variable: {} },
});

// why: "none" also holds for an organization or a space, which has no person at all
const personOnly = (condition: FacetCondition): FacetCondition => ({
  all: [{ field: 'customerModel', operator: 'equals', value: 'User' }, condition],
});

/** What the segment editor offers and calls each thing. It changes no rule: `customerRelationshipLens` decides what one may read. */
export const segmentRuleDecoration: Decoration = {
  facets: [
    { label: 'Person has tag', condition: personTagged('any') },
    { label: 'Person does not have tag', condition: personOnly(personTagged('none')) },
    { label: 'Person was emailed in', condition: personEmailed('any') },
    { label: 'Person was not emailed in', condition: personOnly(personEmailed('none')) },
    { label: 'Customer is in segment', condition: inSegment('any') },
    { label: 'Customer is not in segment', condition: inSegment('none') },
    { path: 'customerUser', label: 'Person' },
    { path: 'customerOrganization', label: 'Organization' },
    { path: 'customerSpace', label: 'Space' },
  ],
  labels: {
    models: {
      'CustomerRelationship.createdAt': { label: 'Customer since' },
      'CustomerRelationship.customerModel': {
        label: 'Kind of customer',
        values: { User: { label: 'Person' } },
      },
      CustomerRelationship: { label: 'Customer' },
      SegmentMember: { label: 'Segments' },
      TagAttachment: { label: 'Tags' },
      'User.communicationsReceived': { label: 'Messages received' },
    },
  },
};
