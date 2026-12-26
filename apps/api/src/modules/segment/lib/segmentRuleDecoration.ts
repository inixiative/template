/**
 * @atlas
 * @kind config
 * @partOf feature:segment
 * @uses primitive:shared
 */
import type { Decoration, FacetCondition } from '@inixiative/rules-builder';
import { SHARED_FIELD_LABELS } from '@template/shared/rules';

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

/** What the segment editor offers and calls each thing. It changes no rule: `segmentRuleLens` decides what one may read. */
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
      ...SHARED_FIELD_LABELS,
      CommunicationLog: { label: 'Messages' },
      'CommunicationLog.channel': { label: 'Channel' },
      'CommunicationLog.createdAt': { label: 'Created on' },
      'CommunicationLog.kind': { label: 'Kind of message' },
      'CommunicationLog.sentAt': { label: 'Sent on' },
      'CommunicationLog.status': { label: 'Delivery status' },
      Contact: { label: 'Contact details' },
      'Contact.acceptedKinds': { label: 'Accepts these messages' },
      'Contact.createdAt': { label: 'Added on' },
      'Contact.deliverability': { label: 'Deliverability' },
      'Contact.subtype': { label: 'Subtype' },
      'Contact.type': { label: 'Type' },
      'Contact.valueKey': { label: 'Address, number or username' },
      'Contact.verifiedAt': { label: 'Verified on' },
      'CustomerRelationship.acceptedKinds': { label: 'Accepts these messages' },
      'CustomerRelationship.createdAt': { label: 'Customer since' },
      'CustomerRelationship.customerModel': {
        label: 'Kind of customer',
        values: { User: { label: 'Person' } },
      },
      'CustomerRelationship.updatedAt': { label: 'Last changed' },
      'Organization.createdAt': { label: 'Created on' },
      'Space.createdAt': { label: 'Created on' },
      'User.createdAt': { label: 'Added on' },
      'User.emailVerified': { label: 'Email is verified' },
      'User.lastLoginAt': { label: 'Last login' },
    },
  },
};
