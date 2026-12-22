/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses feature:segment
 */
import {
  db,
  type RuleReferenceRow,
  ruleReferenceTargetState,
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import { chunk, groupBy, uniq } from 'lodash-es';
import { RULE_REFERENCE_SURFACES } from '#/hooks/ruleReference/surfaces';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import {
  type SegmentRuleState,
  segmentRuleStates,
} from '#/modules/segment/services/segmentRuleHealth';

type SourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

const fetchSegmentRuleStatesById = async (
  segmentIds: readonly string[],
): Promise<Map<string, SegmentRuleState>> => {
  if (!segmentIds.length) return new Map();
  const segments = [];
  for (const idChunk of chunk(segmentIds, HOOK_FETCH_CHUNK_SIZE)) {
    segments.push(...(await db.segment.findMany({ where: { id: { in: idChunk } } })));
  }
  return segments.length ? segmentRuleStates(segments) : new Map();
};

const fetchOutboundEdgesForSources = async (
  sources: readonly { model: RuleReferenceSourceModel; id: string }[],
): Promise<SourceEdgeRow[]> => {
  const edges: SourceEdgeRow[] = [];
  for (const sourceChunk of chunk(sources, HOOK_FETCH_CHUNK_SIZE)) {
    edges.push(
      ...((await db.ruleReference.findMany({
        where: wherePolymorphicSideIsOneOf('RuleReference', 'sourceModel', sourceChunk),
      })) as SourceEdgeRow[]),
    );
  }
  return edges;
};

/**
 * Returns `referenceKey`s of sources in `sourcesByModel` that already have rule issues before
 * the previewed delete, evaluated in one batched `segmentRuleStates` pass.
 */
export const fetchPreexistingDegradedRuleSourceKeys = async (
  sourcesByModel: ReadonlyMap<RuleReferenceSourceModel, ReadonlySet<string>>,
): Promise<Set<string>> => {
  const segmentIds = [...(sourcesByModel.get('Segment') ?? [])];
  const nonSegmentSources: { model: RuleReferenceSourceModel; id: string }[] = [];
  for (const [model, ids] of sourcesByModel) {
    if (model === 'Segment') continue;
    for (const id of ids) nonSegmentSources.push({ model, id });
  }

  const outboundEdges = nonSegmentSources.length
    ? await fetchOutboundEdgesForSources(nonSegmentSources)
    : [];
  const outboundBySourceKey = groupBy(outboundEdges, (edge) =>
    referenceKey({ model: edge.sourceModel, id: edge.sourceId }),
  );

  const referencedSegmentIds = outboundEdges.flatMap((edge) =>
    RULE_REFERENCE_SURFACES[edge.sourceModel].degradesOnSegmentDegradation &&
    edge.targetModel === 'Segment' &&
    ruleReferenceTargetState(edge) === 'existing'
      ? [edge.targetId]
      : [],
  );

  const segmentStates = await fetchSegmentRuleStatesById(
    uniq([...segmentIds, ...referencedSegmentIds]),
  );
  const preexisting = new Set<string>();

  for (const id of segmentIds) {
    const state = segmentStates.get(id);
    if (!state || state.issues.length > 0) {
      preexisting.add(referenceKey({ model: 'Segment', id }));
    }
  }

  for (const { model, id } of nonSegmentSources) {
    const key = referenceKey({ model, id });
    const outbound = outboundBySourceKey[key] ?? [];
    const hasDeadEdge = outbound.some((edge) => ruleReferenceTargetState(edge) !== 'existing');
    if (hasDeadEdge) {
      preexisting.add(key);
      continue;
    }
    if (RULE_REFERENCE_SURFACES[model].degradesOnSegmentDegradation) {
      const hasDegradedSegment = outbound.some(
        (edge) =>
          edge.targetModel === 'Segment' &&
          (segmentStates.get(edge.targetId)?.issues.length ?? 0) > 0,
      );
      if (hasDegradedSegment) preexisting.add(key);
    }
  }

  return preexisting;
};
