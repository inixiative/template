/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphismConfigForModel } from '@template/db';

// The relation names of a false-polymorphic axis, one per model it can point at.
const axisRelations = (model: 'Entitlement' | 'RuleReference', side: string) =>
  Object.keys(
    polymorphismConfigForModel(model)?.axes.find((axis) => axis.field === `${side}Model`)?.fkMap ??
      {},
  )
    .filter((value) => value !== 'admin')
    .map((value) => `${side}${value}`);

// Reference relations that do NOT cascade, keyed by child model → its relation
// field. An FK is ownership by default; list the edges that merely point at a
// counterparty or an author — those rows outlive the referenced parent.
export const CASCADE_EXEMPT = {
  CustomerRelationship: ['customerOrganization', 'customerSpace', 'customerUser'],
  // An entitlement acts from its anchor; it does not belong to it. A deleted anchor is stamped on
  // the row (`sourceDeletedAt`), and the row dies only with its target.
  Entitlement: axisRelations('Entitlement', 'source'),
  // A binding belongs to its bound resource, not to the source artifact it points at.
  ResourceBinding: ['sourceArtifact'],
  // A rule names these rows; it does not own them. Tombstoning one stamps the edges that name it
  // (ruleReference:target) — deleting them would erase the record that a rule is degraded.
  RuleReference: axisRelations('RuleReference', 'target'),
} as const satisfies Record<string, readonly string[]>;

export type CascadeExemptImpact = 'ruleDegrades' | 'survivingReference';

export const CASCADE_EXEMPT_IMPACT: Record<keyof typeof CASCADE_EXEMPT, CascadeExemptImpact> = {
  CustomerRelationship: 'survivingReference',
  Entitlement: 'survivingReference',
  ResourceBinding: 'survivingReference',
  RuleReference: 'ruleDegrades',
};

export const cascadeExemptImpactOf = (model: string): CascadeExemptImpact | null =>
  CASCADE_EXEMPT_IMPACT[model as keyof typeof CASCADE_EXEMPT] ?? null;
