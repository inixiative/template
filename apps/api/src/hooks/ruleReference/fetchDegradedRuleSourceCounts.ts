/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment
 */
import {
  db,
  isRuleReferenceableModel,
  type ModelName,
  type RuleReferenceRow,
  ruleReferenceTargets,
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { Segment } from '@template/db/generated/client/client';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk, groupBy, uniq } from 'lodash-es';
import { fetchRowsById, HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import { segmentRuleStates } from '#/modules/segment/services/segmentRuleHealth';

type RuleReferenceSurfaceSource = ModelRow<RuleReferenceSourceModel>;

type RuleReferenceSourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

const DEGRADES_ON_SEGMENT_DEGRADATION: Record<RuleReferenceSourceModel, boolean> = {
  Segment: true,
  EmailComponent: true,
  EmailTemplate: true,
  Entitlement: false,
};

const fetchIncomingSources = async (
  targets: readonly { model: ModelName; id: string }[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const sources: RuleReferenceSurfaceSource[] = [];
  for (const targetChunk of chunk(targets, HOOK_FETCH_CHUNK_SIZE)) {
    const edges = (await db.ruleReference.findMany({
      where: {
        targetDeletedAt: null,
        ...wherePolymorphicSideIsOneOf('RuleReference', 'targetModel', targetChunk),
      },
    })) as RuleReferenceSourceEdgeRow[];
    const edgeTargets = ruleReferenceTargets(edges);
    for (let index = 0; index < edges.length; index++) {
      const edge = edges[index];
      if (edge && edgeTargets[index]?.state === 'existing') {
        sources.push({ model: edge.sourceModel, id: edge.sourceId });
      }
    }
  }
  return sources;
};

const fetchOutboundEdgesBySourceKey = async (
  sources: readonly RuleReferenceSurfaceSource[],
): Promise<Record<string, RuleReferenceSourceEdgeRow[]>> => {
  const edges: RuleReferenceSourceEdgeRow[] = [];
  for (const sourceChunk of chunk(sources, HOOK_FETCH_CHUNK_SIZE)) {
    edges.push(
      ...((await db.ruleReference.findMany({
        where: wherePolymorphicSideIsOneOf('RuleReference', 'sourceModel', sourceChunk),
      })) as RuleReferenceSourceEdgeRow[]),
    );
  }
  return groupBy(edges, (edge) => referenceKey({ model: edge.sourceModel, id: edge.sourceId }));
};

const fetchHealthyOtherSources = async (
  sources: readonly RuleReferenceSurfaceSource[],
  ensureSegmentStates: (segmentIds: readonly string[]) => Promise<void>,
  segmentDegradedById: ReadonlyMap<string, boolean>,
): Promise<RuleReferenceSurfaceSource[]> => {
  if (!sources.length) return [];
  const outboundByKey = await fetchOutboundEdgesBySourceKey(sources);
  const targetsByKey = new Map(
    sources.map((source) => {
      const key = referenceKey(source);
      return [key, ruleReferenceTargets(outboundByKey[key] ?? [])];
    }),
  );

  const targetSegmentIds = uniq(
    sources.flatMap((source) =>
      DEGRADES_ON_SEGMENT_DEGRADATION[source.model]
        ? (targetsByKey.get(referenceKey(source)) ?? []).flatMap((target) =>
            target.model === 'Segment' && target.state === 'existing' ? [target.id] : [],
          )
        : [],
    ),
  );
  await ensureSegmentStates(targetSegmentIds);

  return sources.filter((source) => {
    const targets = targetsByKey.get(referenceKey(source)) ?? [];
    if (targets.some((target) => target.state !== 'existing')) return false;
    if (
      DEGRADES_ON_SEGMENT_DEGRADATION[source.model] &&
      targets.some((target) => target.model === 'Segment' && segmentDegradedById.get(target.id))
    ) {
      return false;
    }
    return true;
  });
};

export const fetchDegradedRuleSourceCounts = async (
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Promise<Record<string, number>> => {
  const seen = new Set<string>();
  let frontier: { model: ModelName; id: string }[] = [];
  for (const [model, rows] of removedRowsByModel) {
    for (const row of rows) {
      if (typeof row.id !== 'string') continue;
      seen.add(referenceKey({ model, id: row.id }));
      if (isRuleReferenceableModel(model)) frontier.push({ model: model as ModelName, id: row.id });
    }
  }
  if (!frontier.length) return {};

  const segmentDegradedById = new Map<string, boolean>();
  const ensureSegmentStates = async (segmentIds: readonly string[]): Promise<void> => {
    const missing = uniq(segmentIds).filter((id) => !segmentDegradedById.has(id));
    if (!missing.length) return;
    const rows = Object.values(await fetchRowsById<Segment>('Segment', missing));
    const states = rows.length ? await segmentRuleStates(rows) : new Map();
    for (const [id, state] of states) segmentDegradedById.set(id, state.issues.length > 0);
    for (const id of missing) {
      if (!segmentDegradedById.has(id)) segmentDegradedById.set(id, true);
    }
  };

  const counts: Record<string, number> = {};
  for (let hop = 0; frontier.length; hop++) {
    const hopSources: RuleReferenceSurfaceSource[] = [];
    for (const source of await fetchIncomingSources(frontier)) {
      if (hop > 0 && !DEGRADES_ON_SEGMENT_DEGRADATION[source.model]) continue;
      const key = referenceKey(source);
      if (seen.has(key)) continue;
      seen.add(key);
      hopSources.push(source);
    }
    if (!hopSources.length) break;

    const segmentIds = hopSources
      .filter((source) => source.model === 'Segment')
      .map((source) => source.id);
    const otherSources = hopSources.filter((source) => source.model !== 'Segment');

    await ensureSegmentStates(segmentIds);
    const healthySegmentIds = segmentIds.filter((id) => segmentDegradedById.get(id) === false);
    const healthyOtherSources = await fetchHealthyOtherSources(
      otherSources,
      ensureSegmentStates,
      segmentDegradedById,
    );

    if (healthySegmentIds.length) {
      counts.Segment = (counts.Segment ?? 0) + healthySegmentIds.length;
    }
    for (const source of healthyOtherSources) {
      counts[source.model] = (counts[source.model] ?? 0) + 1;
    }
    frontier = healthySegmentIds.map((id) => ({ model: 'Segment' as const, id }));
  }

  return counts;
};
