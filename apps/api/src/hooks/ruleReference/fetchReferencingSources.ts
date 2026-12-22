/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import {
  db,
  type ModelName,
  type RuleReferenceRow,
  ruleReferenceTargetState,
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk } from 'lodash-es';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';

export type RuleReferenceSurfaceSource = ModelRow<RuleReferenceSourceModel>;

export type RuleReferenceSourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

export const fetchReferencingSources = async (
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
    for (const edge of edges) {
      if (ruleReferenceTargetState(edge) === 'existing') {
        sources.push({ model: edge.sourceModel, id: edge.sourceId });
      }
    }
  }
  return sources;
};
