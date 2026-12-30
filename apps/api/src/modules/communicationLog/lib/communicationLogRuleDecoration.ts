/**
 * @atlas
 * @kind config
 * @partOf feature:email
 * @uses none
 */
import type { Decoration } from '@inixiative/rules-builder';

const MODEL_LABELS = {
  CommunicationLog: { label: 'Message' },
  CommunicationComponentVersion: { label: 'Components' },
  'CommunicationComponentVersion.emailComponent': { label: 'Component' },
  EmailTemplate: { label: 'Template' },
  EmailComponent: { label: 'Component' },
};

export const communicationLogRuleDecoration: Decoration = {
  facets: [
    {
      label: 'Contains component',
      condition: {
        field: 'componentVersions',
        arrayOperator: 'any',
        condition: { field: 'emailComponent.slug', operator: 'equals', variable: {} },
      },
    },
  ],
  labels: { models: MODEL_LABELS },
};
