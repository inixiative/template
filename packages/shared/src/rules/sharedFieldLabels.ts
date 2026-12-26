/**
 * @atlas
 * @kind config
 * @partOf primitive:shared
 * @uses none
 */

/** What both rule editors call the models and fields they both show. Names only one of them shows are in its own decoration. */
export const SHARED_FIELD_LABELS = {
  CustomerRelationship: { label: 'Customer' },
  Organization: { label: 'Organization' },
  'Organization.createdAt': { label: 'Created on' },
  'Organization.name': { label: 'Name' },
  Segment: { label: 'Segment' },
  SegmentMember: { label: 'Segments' },
  Space: { label: 'Space' },
  'Space.name': { label: 'Name' },
  Tag: { label: 'Tag' },
  'Tag.name': { label: 'Tag name' },
  TagAttachment: { label: 'Tags' },
  'User.email': { label: 'Email' },
  'User.name': { label: 'Name' },
};
