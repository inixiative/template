/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment, feature:email
 */
import { isRuleReferenceableModel, type ModelName } from '@template/db';
import { referenceKey } from '@template/shared/rules';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { countBy } from 'es-toolkit';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import { DEGRADES_ON_SEGMENT_DEGRADATION } from '#/lib/deleteImpact/degradesOnSegmentDegradation';
import { fetchHealthyRuleReferenceSources } from '#/lib/deleteImpact/fetchHealthyRuleReferenceSources';
import { fetchNewlyDegradedEmailTemplateCount } from '#/lib/deleteImpact/fetchNewlyDegradedEmailTemplateCount';
import {
  fetchRuleReferenceEdges,
  type RuleReferenceSourceRow,
} from '#/lib/deleteImpact/fetchRuleReferenceEdges';

const fetchInboundSources = async (
  initialTargets: readonly ModelRow<ModelName>[],
  seen: Set<string>,
): Promise<RuleReferenceSourceRow[]> => {
  const sources: RuleReferenceSourceRow[] = [];
  let frontier: readonly ModelRow<ModelName>[] = initialTargets;

  for (let hop = 0; frontier.length; hop++) {
    const nextFrontier: ModelRow<ModelName>[] = [];
    for (const edge of await fetchRuleReferenceEdges('targetModel', frontier)) {
      const source: RuleReferenceSourceRow = { model: edge.sourceModel, id: edge.sourceId };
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

export const fetchNewlyDegradedRowCounts = async (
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

  const sources = await fetchInboundSources(initialTargets, seen);
  const healthyNonTemplateSources = await fetchHealthyRuleReferenceSources(
    sources.filter((source) => source.model !== 'EmailTemplate'),
  );
  const counts = countBy(healthyNonTemplateSources, (source) => source.model);

  const inboundTemplateIds = sources
    .filter((source) => source.model === 'EmailTemplate')
    .map((source) => source.id);
  const inboundComponentIds = sources
    .filter((source) => source.model === 'EmailComponent')
    .map((source) => source.id);

  const removedTemplateIds = new Set<string>();
  for (const row of removedRowsByModel.get('EmailTemplate') ?? []) {
    if (typeof row.id === 'string') removedTemplateIds.add(row.id);
  }
  const degradingTargetKeys = new Set<string>([
    ...initialTargets.map(referenceKey),
    ...healthyNonTemplateSources.filter((source) => source.model === 'Segment').map(referenceKey),
  ]);

  const emailTemplateCount = await fetchNewlyDegradedEmailTemplateCount(
    inboundTemplateIds,
    inboundComponentIds,
    removedTemplateIds,
    degradingTargetKeys,
  );
  if (emailTemplateCount > 0) counts.EmailTemplate = emailTemplateCount;

  return counts;
};
