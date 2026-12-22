/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses feature:segment
 */
import {
  db,
  type ModelName,
  RULE_REFERENCEABLE_MODELS,
  type RuleReferenceRow,
  ruleReferenceTargets,
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { chunk, groupBy } from 'lodash-es';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import {
  type SegmentRuleState,
  segmentRuleStates,
} from '#/modules/segment/services/segmentRuleHealth';

type SourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

const RULE_REFERENCEABLE_SET = new Set<string>(RULE_REFERENCEABLE_MODELS);

const rowKey = (model: string, id: string): string => `${model}:${id}`;

const isExistingEdge = (edge: RuleReferenceRow): boolean =>
  ruleReferenceTargets([edge])[0]?.state === 'existing';

const fetchExistingEdgesForTargets = async (
  targets: { model: ModelName; id: string }[],
): Promise<SourceEdgeRow[]> => {
  const edges: SourceEdgeRow[] = [];
  for (const targetChunk of chunk(targets, HOOK_FETCH_CHUNK_SIZE)) {
    const rows = (await db.ruleReference.findMany({
      where: {
        targetDeletedAt: null,
        ...wherePolymorphicSideIsOneOf('RuleReference', 'targetModel', targetChunk),
      },
    })) as SourceEdgeRow[];
    for (const row of rows) if (isExistingEdge(row)) edges.push(row);
  }
  return edges;
};

const fetchSegmentStatesById = async (
  segmentIds: string[],
  known: Map<string, SegmentRuleState>,
): Promise<void> => {
  const missing = segmentIds.filter((id) => !known.has(id));
  if (!missing.length) return;
  const segments = [];
  for (const idChunk of chunk(missing, HOOK_FETCH_CHUNK_SIZE)) {
    segments.push(
      ...(await db.withoutDeleted(() => db.segment.findMany({ where: { id: { in: idChunk } } }))),
    );
  }
  if (!segments.length) return;
  for (const [id, state] of await segmentRuleStates(segments)) known.set(id, state);
};

/**
 * Counts surviving rule-bearing rows (`Segment`, `EmailTemplate`, `EmailComponent`, `Entitlement`)
 * that would newly degrade if `doomedIdsByModel` were deleted.
 *
 * Mirrors runtime rule health:
 * - Hop 1 hits every `RuleReferenceSourceModel` pointing at any doomed target.
 * - Transitive hops follow incoming `Segment -> Segment` edges (matching `segmentRuleStates` and
 *   `fetchReferenceKeysExcludingDegradedSegments`); `Entitlement.where` does not propagate Segment
 *   degradation, so transitive hops stop before `Entitlement`.
 * - Sources that are themselves in `doomedIdsByModel` or already degraded before this delete are
 *   excluded.
 */
export const fetchDegradedRuleSources = async (
  doomedIdsByModel: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<Record<string, number>> => {
  const doomedKeys = new Set<string>();
  const targets: { model: ModelName; id: string }[] = [];
  for (const [model, ids] of doomedIdsByModel) {
    for (const id of ids) {
      doomedKeys.add(rowKey(model, id));
      if (RULE_REFERENCEABLE_SET.has(model)) targets.push({ model: model as ModelName, id });
    }
  }
  if (!targets.length) return {};

  const reachedByModel = new Map<RuleReferenceSourceModel, Set<string>>();
  const visitedSegments = new Set<string>();
  const addReached = (model: RuleReferenceSourceModel, id: string): boolean => {
    if (doomedKeys.has(rowKey(model, id))) return false;
    let ids = reachedByModel.get(model);
    if (!ids) {
      ids = new Set();
      reachedByModel.set(model, ids);
    }
    const isNew = !ids.has(id);
    ids.add(id);
    return isNew;
  };

  let segmentFrontier: string[] = [];
  for (const edge of await fetchExistingEdgesForTargets(targets)) {
    const added = addReached(edge.sourceModel, edge.sourceId);
    if (added && edge.sourceModel === 'Segment' && !visitedSegments.has(edge.sourceId)) {
      visitedSegments.add(edge.sourceId);
      segmentFrontier.push(edge.sourceId);
    }
  }

  // Transitive closure over Segment -> Segment (cycles are blocked on write; visitedSegments guards malformed data).
  while (segmentFrontier.length) {
    const nextFrontier: string[] = [];
    const incoming = await fetchExistingEdgesForTargets(
      segmentFrontier.map((id) => ({ model: 'Segment', id })),
    );
    for (const edge of incoming) {
      if (edge.sourceModel === 'Entitlement') continue;
      const added = addReached(edge.sourceModel, edge.sourceId);
      if (added && edge.sourceModel === 'Segment' && !visitedSegments.has(edge.sourceId)) {
        visitedSegments.add(edge.sourceId);
        nextFrontier.push(edge.sourceId);
      }
    }
    segmentFrontier = nextFrontier;
  }

  if (!reachedByModel.size) return {};

  const segmentStates = new Map<string, SegmentRuleState>();
  const reachedSegmentIds = [...(reachedByModel.get('Segment') ?? [])];
  if (reachedSegmentIds.length) {
    await fetchSegmentStatesById(reachedSegmentIds, segmentStates);
  }

  const nonSegmentSources: { model: RuleReferenceSourceModel; id: string }[] = [];
  for (const [model, ids] of reachedByModel) {
    if (model === 'Segment') continue;
    for (const id of ids) nonSegmentSources.push({ model, id });
  }

  const outboundBySource = new Map<string, SourceEdgeRow[]>();
  if (nonSegmentSources.length) {
    const allOutbound: SourceEdgeRow[] = [];
    for (const sourceChunk of chunk(nonSegmentSources, HOOK_FETCH_CHUNK_SIZE)) {
      allOutbound.push(
        ...((await db.ruleReference.findMany({
          where: wherePolymorphicSideIsOneOf('RuleReference', 'sourceModel', sourceChunk),
        })) as SourceEdgeRow[]),
      );
    }
    for (const [key, edges] of Object.entries(
      groupBy(allOutbound, (edge) => rowKey(edge.sourceModel, edge.sourceId)),
    )) {
      outboundBySource.set(key, edges);
    }

    const emailReferencedSegmentIds = [
      ...new Set(
        allOutbound.flatMap((edge) =>
          (edge.sourceModel === 'EmailTemplate' || edge.sourceModel === 'EmailComponent') &&
          edge.targetModel === 'Segment' &&
          isExistingEdge(edge)
            ? [edge.targetId]
            : [],
        ),
      ),
    ];
    if (emailReferencedSegmentIds.length) {
      await fetchSegmentStatesById(emailReferencedSegmentIds, segmentStates);
    }
  }

  const counts: Record<string, number> = {};
  for (const model of [...reachedByModel.keys()].sort()) {
    const ids = reachedByModel.get(model);
    if (!ids?.size) continue;

    let newlyDegraded = 0;
    for (const id of ids) {
      if (model === 'Segment') {
        const state = segmentStates.get(id);
        if (state && state.issues.length === 0) newlyDegraded++;
        continue;
      }

      const outbound = outboundBySource.get(rowKey(model, id)) ?? [];
      const hasPreexistingDeadEdge = ruleReferenceTargets(outbound).some(
        (target) => target.state !== 'existing',
      );
      if (hasPreexistingDeadEdge) continue;

      if (model === 'EmailTemplate' || model === 'EmailComponent') {
        const hasPreexistingDegradedSegment = outbound.some(
          (edge) =>
            edge.targetModel === 'Segment' &&
            (segmentStates.get(edge.targetId)?.issues.length ?? 0) > 0,
        );
        if (hasPreexistingDegradedSegment) continue;
      }

      newlyDegraded++;
    }

    if (newlyDegraded > 0) counts[model] = newlyDegraded;
  }

  return counts;
};
