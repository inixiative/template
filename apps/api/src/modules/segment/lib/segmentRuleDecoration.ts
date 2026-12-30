/**
 * @atlas
 * @kind config
 * @partOf feature:segment
 * @uses none
 */
import type { Decoration, FacetCondition } from '@inixiative/rules-builder';

const userTagged: FacetCondition = {
  field: 'customerUser.tagAttachments',
  arrayOperator: 'any',
  condition: { field: 'tag.id', operator: 'equals', variable: {} },
};

const userEmailed: FacetCondition = {
  field: 'customerUser.communicationLogsAsRecipient',
  arrayOperator: 'any',
  condition: {
    all: [
      { field: 'channel', operator: 'equals', value: 'email' },
      { field: 'status', operator: 'equals', value: 'sent' },
      { field: 'sentAt', dateOperator: 'within', variable: { default: { ago: { days: 30 } } } },
    ],
  },
};

const MODEL_LABELS = {
  CommunicationLog: { label: 'Messages' },
  CustomerRelationship: { label: 'Customer' },
  Organization: { label: 'Organization' },
  SegmentMember: { label: 'Segments' },
  'SegmentMember.segment': { label: 'Segment' },
  Space: { label: 'Space' },
  TagAttachment: { label: 'Tags' },
  'TagAttachment.tag': { label: 'Tag' },
  User: { label: 'User' },
};

/** What the segment editor offers and calls each thing. It changes no rule: `segmentRuleLens` decides what one may read. */
export const segmentRuleDecoration: Decoration = {
  facets: [
    { label: 'User has tag', condition: userTagged },
    { label: 'User was emailed in', condition: userEmailed },
    { path: 'customerUser' },
    { path: 'customerOrganization' },
    { path: 'customerSpace' },
  ],
  labels: { models: MODEL_LABELS },
};
