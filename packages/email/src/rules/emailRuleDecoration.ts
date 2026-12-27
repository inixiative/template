/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type Decoration,
  type Facet,
  type FacetCondition,
  resolve,
  validateDecoration,
} from '@inixiative/rules-builder';
import { SCOPE_ROOTS, type ScopeRoot } from '@template/email/render/conditionParser';
import type { EmailSurface } from '@template/email/rules/emailLens';
import { pickBy } from 'es-toolkit';

const recipientTagged: FacetCondition = {
  field: 'recipient.tagAttachments',
  arrayOperator: 'any',
  condition: { field: 'tag.id', operator: 'equals', variable: {} },
};

const recipientInSegment: FacetCondition = {
  field: 'recipient.customerRelationshipsAsCustomer',
  arrayOperator: 'any',
  condition: {
    field: 'segmentMembers',
    arrayOperator: 'any',
    condition: { field: 'segment.id', operator: 'equals', variable: {} },
  },
};

const FACETS: Facet[] = [
  { label: 'Recipient has tag', condition: recipientTagged },
  { label: 'Recipient is in segment', condition: recipientInSegment },
  ...SCOPE_ROOTS.map((path) => ({ path })),
];

const MODEL_LABELS = {
  CustomerRelationship: { label: 'Customer' },
  OrganizationUser: { label: 'Organizations' },
  SegmentMember: { label: 'Segments' },
  'SegmentMember.segment': { label: 'Segment' },
  SpaceUser: { label: 'Spaces' },
  TagAttachment: { label: 'Tags' },
  'TagAttachment.tag': { label: 'Tag' },
  'User.customerRelationshipsAsCustomer': { label: 'Customer of' },
};

const PATH_LABELS: Record<ScopeRoot, { label: string }> = {
  sender: { label: 'Sender' },
  recipient: { label: 'Recipient' },
  data: { label: 'Data' },
  system: { label: 'System' },
};

/** What the email rule editor offers and calls each thing: the presets and branches this template's lens admits. */
export const emailRuleDecoration = (source: EmailSurface): Decoration => {
  const surface = resolve(source);
  const facets = FACETS.filter((facet) => !validateDecoration(surface, { facets: [facet] }).length);
  return {
    facets,
    labels: {
      models: MODEL_LABELS,
      paths: pickBy(PATH_LABELS, (_, root) => facets.some(({ path }) => path === root)),
    },
  };
};
