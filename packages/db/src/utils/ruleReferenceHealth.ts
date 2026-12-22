/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphicKeyColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';
import { type RuleReference, referenceKey } from '@template/shared/rules';

/** The shape a rule-reference edge has to arrive in for its target to be readable. No relations. */
export type RuleReferenceRow = {
  targetModel: string;
  targetId: string;
  targetDeletedAt?: Date | null;
} & Record<string, unknown>;

export type RuleReferenceTarget = RuleReference & {
  key: string;
  state: 'existing' | 'deleted' | 'purged';
};

const purged = (edge: RuleReferenceRow): boolean => {
  const column = polymorphicKeyColumn(
    'RuleReference',
    'targetModel',
    edge.targetModel as ModelName,
  );
  return !column || edge[column] == null;
};

export const ruleReferenceTargetState = (
  edge: RuleReferenceRow,
  removedKeys?: ReadonlySet<string>,
): RuleReferenceTarget['state'] => {
  if (edge.targetDeletedAt != null) return 'deleted';
  if (purged(edge)) return 'purged';
  if (removedKeys?.has(referenceKey({ model: edge.targetModel, id: edge.targetId }))) {
    return 'deleted';
  }
  return 'existing';
};

/**
 * Each edge's target and its state, read from the edge rows alone: a soft delete is the copied
 * `targetDeletedAt`, a purge is a null typed FK beside the `targetId` that still names the row.
 */
export const ruleReferenceTargets = (
  edges: RuleReferenceRow[],
  removedKeys?: ReadonlySet<string>,
): RuleReferenceTarget[] =>
  edges.map((edge) => ({
    model: edge.targetModel,
    id: edge.targetId,
    key: referenceKey({ model: edge.targetModel, id: edge.targetId }),
    state: ruleReferenceTargetState(edge, removedKeys),
  }));
