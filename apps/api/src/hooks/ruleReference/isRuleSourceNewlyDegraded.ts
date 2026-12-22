/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { ruleReferenceTargetState } from '@template/db';
import type { RuleReferenceSourceEdgeRow } from '#/hooks/ruleReference/fetchReferencingSources';
import type { SegmentRuleState } from '#/modules/segment/services/segmentRuleHealth';

export type SegmentBeforeAndAfterStates = {
  before: ReadonlyMap<string, SegmentRuleState>;
  after: ReadonlyMap<string, SegmentRuleState>;
};

export const isRuleSourceNewlyDegraded = (
  edges: readonly RuleReferenceSourceEdgeRow[],
  removedKeys: ReadonlySet<string>,
  segmentStates?: SegmentBeforeAndAfterStates,
): boolean => {
  const degradedIn = (phase: 'before' | 'after'): boolean => {
    const removed = phase === 'after' ? removedKeys : undefined;
    const states = segmentStates?.[phase];
    return edges.some(
      (edge) =>
        ruleReferenceTargetState(edge, removed) !== 'existing' ||
        (states != null &&
          edge.targetModel === 'Segment' &&
          (states.get(edge.targetId)?.issues.length ?? 0) > 0),
    );
  };
  return !degradedIn('before') && degradedIn('after');
};
