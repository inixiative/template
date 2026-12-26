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
import { SCOPE_ROOTS, type ScopeRoot } from '@template/email/render/conditionParser';
import type { EmailSurface } from '@template/email/rules/emailLens';
import { SHARED_FIELD_LABELS, SHARED_MODEL_LABELS } from '@template/shared/rules';
import { pickBy } from 'es-toolkit';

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
  ...SCOPE_ROOTS.map((path) => ({ path })),
];

const MODEL_LABELS = {
  ...SHARED_MODEL_LABELS,
  OrganizationUser: { label: 'Organizations' },
  SpaceUser: { label: 'Spaces' },
};

const FIELD_LABELS = {
  ...SHARED_FIELD_LABELS,
  'EmailSystem.now': { label: 'Today’s date' },
  'EmailSystem.platformName': { label: 'Platform name' },
  'EmailSystem.unsubscribeUrl': { label: 'Unsubscribe link' },
  'EmailSystem.webUrl': { label: 'Website address' },
  'EmailSystem.year': { label: 'Current year' },
  'OrganizationUser.role': { label: 'Role' },
  'Segment.name': { label: 'Name' },
  'SpaceUser.role': { label: 'Role' },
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
      models: { ...MODEL_LABELS, ...FIELD_LABELS },
      paths: pickBy(PATH_LABELS, (_, root) => facets.some(({ path }) => path === root)),
    },
  };
};
