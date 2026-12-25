/**
 * @atlas
 * @kind config
 * @partOf primitive:shared
 * @uses none
 */
type RuleFieldLabel = { label: string; values?: Record<string, { label: string }> };

/** What a rule picker calls each field and list, keyed `Model.field`, or `Model` for every relation to that model. A field missing here shows its schema name. */
export const RULE_FIELD_LABELS: Readonly<Record<string, RuleFieldLabel>> = {
  CommunicationLog: { label: 'Messages' },
  'CommunicationLog.channel': { label: 'Channel' },
  'CommunicationLog.createdAt': { label: 'Created on' },
  'CommunicationLog.kind': { label: 'Kind of message' },
  'CommunicationLog.sentAt': { label: 'Sent on' },
  'CommunicationLog.status': { label: 'Delivery status' },
  Contact: { label: 'Contact details' },
  'Contact.acceptedKinds': { label: 'Accepts these messages' },
  'Contact.createdAt': { label: 'Added on' },
  'Contact.deliverability': { label: 'Can be delivered to' },
  'Contact.subtype': { label: 'Subtype' },
  'Contact.type': { label: 'Type' },
  'Contact.valueKey': { label: 'Address or number' },
  'Contact.verifiedAt': { label: 'Verified on' },
  CustomerRelationship: { label: 'Customer' },
  'CustomerRelationship.acceptedKinds': { label: 'Accepts these messages' },
  'CustomerRelationship.createdAt': { label: 'Customer since' },
  'CustomerRelationship.customerModel': {
    label: 'Kind of customer',
    values: { User: { label: 'Person' } },
  },
  'CustomerRelationship.updatedAt': { label: 'Last changed' },
  'Organization.createdAt': { label: 'Created on' },
  'Organization.name': { label: 'Name' },
  Segment: { label: 'Segment' },
  SegmentMember: { label: 'Segments' },
  'Space.createdAt': { label: 'Created on' },
  'Space.name': { label: 'Name' },
  Tag: { label: 'Tag' },
  'Tag.name': { label: 'Tag name' },
  TagAttachment: { label: 'Tags' },
  'User.communicationsReceived': { label: 'Messages received' },
  'User.createdAt': { label: 'Signed up on' },
  'User.email': { label: 'Email' },
  'User.emailVerified': { label: 'Email is verified' },
  'User.lastLoginAt': { label: 'Last login' },
  'User.name': { label: 'Name' },
};
