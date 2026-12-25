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
import { SCOPE_ROOTS } from '@template/email/render/conditionParser';
import { type EmailLens, emailSurface } from '@template/email/rules/emailLens';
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

const RECIPIENT_PRESETS: Facet[] = [
  { label: 'Recipient has tag', condition: recipientTagged('any') },
  { label: 'Recipient does not have tag', condition: recipientTagged('none') },
  { label: 'Recipient is in segment', condition: recipientInSegment('any') },
  { label: 'Recipient is not in segment', condition: recipientInSegment('none') },
];

/** What the email rule editor offers and calls each thing: the presets this template's lens admits, then one section per slot. */
export const emailRuleDecoration = (lens: EmailLens): Decoration => {
  const surface = resolve(emailSurface(lens));
  return {
    facets: [
      ...RECIPIENT_PRESETS.filter(
        (preset) => !validateDecoration(surface, { facets: [preset] }).length,
      ),
      ...SCOPE_ROOTS.filter((root) => lens[root]).map((root) => ({
        path: root,
        label: startCase(root),
      })),
    ],
  };
};
