/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:shared
 */
import {
  type Decoration,
  type Facet,
  type FacetCondition,
  resolve,
  validateDecoration,
} from '@inixiative/rules-builder';
import { SCOPE_ROOTS } from '@template/email/render/conditionParser';
import type { EmailSurface } from '@template/email/rules/emailLens';
import { SHARED_FIELD_LABELS } from '@template/shared/rules';
import { startCase } from 'es-toolkit';

type Quantifier = 'any' | 'none';

const recipientTagged = (arrayOperator: Quantifier): FacetCondition => ({
  field: 'recipient.tagAttachments',
  arrayOperator,
  condition: { field: 'tag.id', operator: 'equals', variable: {} },
});

const recipientInSegment = (arrayOperator: Quantifier): FacetCondition => ({
  field: 'recipient.customerRelationshipsAsCustomer',
  arrayOperator,
  condition: {
    field: 'segmentMembers',
    arrayOperator: 'any',
    condition: { field: 'segment.id', operator: 'equals', variable: {} },
  },
});

const FACETS: Facet[] = [
  { label: 'Recipient has tag', condition: recipientTagged('any') },
  { label: 'Recipient does not have tag', condition: recipientTagged('none') },
  { label: 'Recipient is in segment', condition: recipientInSegment('any') },
  { label: 'Recipient is not in segment', condition: recipientInSegment('none') },
  ...SCOPE_ROOTS.map((root) => ({ path: root, label: startCase(root) })),
];

const MODEL_LABELS = {
  ...SHARED_FIELD_LABELS,
  'EmailSystem.now': { label: 'Today’s date' },
  'EmailSystem.platformName': { label: 'Platform name' },
  'EmailSystem.unsubscribeUrl': { label: 'Unsubscribe link' },
  'EmailSystem.webUrl': { label: 'Website address' },
  'EmailSystem.year': { label: 'Current year' },
  'OrganizationUser.role': { label: 'Role' },
  'Segment.name': { label: 'Segment name' },
  'SpaceUser.role': { label: 'Role' },
  'User.customerRelationshipsAsCustomer': { label: 'Customer of' },
  'User.organizationUsers': { label: 'Organizations' },
  'User.spaceUsers': { label: 'Spaces' },
};

/** What the email rule editor offers and calls each thing: the presets and branches this template's lens admits. */
export const emailRuleDecoration = (source: EmailSurface): Decoration => {
  const surface = resolve(source);
  return {
    facets: FACETS.filter((facet) => !validateDecoration(surface, { facets: [facet] }).length),
    labels: { models: MODEL_LABELS },
  };
};
