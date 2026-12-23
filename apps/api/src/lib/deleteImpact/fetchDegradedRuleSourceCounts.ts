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
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk, groupBy, partition } from 'es-toolkit';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import { fetchReferenceKeysExcludingDegradedSegments } from '#/lib/email/fetchReferenceKeysExcludingDegradedSegments';

type RuleReferenceSource = ModelRow<RuleReferenceSourceModel>;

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

const fetchRuleReferenceEdges = async (
  side: 'sourceModel' | 'targetModel',
  rows: readonly ModelRow<ModelName>[],
): Promise<RuleReferenceSourceEdgeRow[]> => {
  const edges: RuleReferenceSourceEdgeRow[] = [];
  for (const rowChunk of chunk(rows, HOOK_FETCH_CHUNK_SIZE)) {
    edges.push(
      ...((await db.ruleReference.findMany({
        where: wherePolymorphicSideIsOneOf('RuleReference', side, rowChunk),
      })) as RuleReferenceSourceEdgeRow[]),
    );
  }
  return edges;
};

const fetchInboundSources = async (
  initialTargets: readonly ModelRow<ModelName>[],
  seen: Set<string>,
): Promise<RuleReferenceSource[]> => {
  const sources: RuleReferenceSource[] = [];
  let frontier: readonly ModelRow<ModelName>[] = initialTargets;

  for (let hop = 0; frontier.length; hop++) {
    const nextFrontier: ModelRow<ModelName>[] = [];
    for (const edge of await fetchRuleReferenceEdges('targetModel', frontier)) {
      const source: RuleReferenceSource = { model: edge.sourceModel, id: edge.sourceId };
      if (hop > 0 && !DEGRADES_ON_SEGMENT_DEGRADATION[source.model]) continue;
      const key = referenceKey(source);
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(source);
      if (source.model === 'Segment') nextFrontier.push(source);
    }
    frontier = nextFrontier;
  }

  return sources;
};

export const fetchDegradedRuleSourceCounts = async (
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Promise<Record<string, number>> => {
  const seen = new Set<string>();
  const initialTargets: ModelRow<ModelName>[] = [];
  for (const [model, rows] of removedRowsByModel) {
    for (const row of rows) {
      if (typeof row.id !== 'string') continue;
      seen.add(referenceKey({ model, id: row.id }));
      if (isRuleReferenceableModel(model)) {
        initialTargets.push({ model: model as ModelName, id: row.id });
      }
    }
  }
  if (!initialTargets.length) return {};

  const sources = await fetchInboundSources(initialTargets, seen);
  if (!sources.length) return {};

  const [segmentSources, nonSegmentSources] = partition(
    sources,
    (source) => source.model === 'Segment',
  );

  const outboundByKey = nonSegmentSources.length
    ? groupBy(await fetchRuleReferenceEdges('sourceModel', nonSegmentSources), (edge) =>
        referenceKey({ model: edge.sourceModel, id: edge.sourceId }),
      )
    : {};
  const targetsByKey = new Map(
    nonSegmentSources.map((source) => {
      const key = referenceKey(source);
      return [key, ruleReferenceTargets(outboundByKey[key] ?? [])];
    }),
  );

  const nonSegmentWithExistingTargets = nonSegmentSources.filter(
    (source) =>
      !(targetsByKey.get(referenceKey(source)) ?? []).some((target) => target.state !== 'existing'),
  );
  const segmentAwareTargets = nonSegmentWithExistingTargets.flatMap((source) =>
    DEGRADES_ON_SEGMENT_DEGRADATION[source.model]
      ? (targetsByKey.get(referenceKey(source)) ?? [])
      : [],
  );

  const healthyKeys = await fetchReferenceKeysExcludingDegradedSegments([
    ...segmentSources,
    ...segmentAwareTargets,
  ]);

  const counts: Record<string, number> = {};
  for (const source of segmentSources) {
    if (healthyKeys.has(referenceKey(source))) counts.Segment = (counts.Segment ?? 0) + 1;
  }
  for (const source of nonSegmentWithExistingTargets) {
    const targets = targetsByKey.get(referenceKey(source)) ?? [];
    if (
      DEGRADES_ON_SEGMENT_DEGRADATION[source.model] &&
      !targets.every((target) => healthyKeys.has(target.key))
    ) {
      continue;
    }
    counts[source.model] = (counts[source.model] ?? 0) + 1;
  }
  return counts;
};
