/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment
 */
import { ruleReferenceTargets } from '@template/db';
import { referenceKey } from '@template/shared/rules';
import { groupBy, partition } from 'es-toolkit';
import { DEGRADES_ON_SEGMENT_DEGRADATION } from '#/lib/deleteImpact/degradesOnSegmentDegradation';
import {
  fetchRuleReferenceEdges,
  type RuleReferenceSourceRow,
} from '#/lib/deleteImpact/fetchRuleReferenceEdges';
import { fetchReferenceKeysExcludingDegradedSegments } from '#/lib/email/fetchReferenceKeysExcludingDegradedSegments';

export const fetchHealthyRuleReferenceSources = async (
  sources: readonly RuleReferenceSourceRow[],
): Promise<RuleReferenceSourceRow[]> => {
  const [segmentSources, nonSegmentSources] = partition(
    sources,
    (source) => source.model === 'Segment',
  );

  const outboundByKey = groupBy(
    await fetchRuleReferenceEdges('sourceModel', nonSegmentSources),
    (edge) => referenceKey({ model: edge.sourceModel, id: edge.sourceId }),
  );
  const targetsByKey = new Map(
    nonSegmentSources.map((source) => {
      const key = referenceKey(source);
      return [key, ruleReferenceTargets(outboundByKey[key] ?? [])];
    }),
  );

  const sourcesWithExistingTargets = nonSegmentSources.filter(
    (source) =>
      !(targetsByKey.get(referenceKey(source)) ?? []).some((target) => target.state !== 'existing'),
  );
  const segmentAwareTargets = sourcesWithExistingTargets.flatMap((source) =>
    DEGRADES_ON_SEGMENT_DEGRADATION[source.model]
      ? (targetsByKey.get(referenceKey(source)) ?? [])
      : [],
  );

  const healthyKeys = await fetchReferenceKeysExcludingDegradedSegments([
    ...segmentSources,
    ...segmentAwareTargets,
  ]);

  return [
    ...segmentSources.filter((source) => healthyKeys.has(referenceKey(source))),
    ...sourcesWithExistingTargets.filter((source) => {
      if (!DEGRADES_ON_SEGMENT_DEGRADATION[source.model]) return true;
      const targets = targetsByKey.get(referenceKey(source)) ?? [];
      return targets.every((target) => healthyKeys.has(target.key));
    }),
  ];
};
