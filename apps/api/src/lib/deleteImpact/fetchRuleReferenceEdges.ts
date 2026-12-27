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
  wherePolymorphicPartyIsOneOf,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk } from 'es-toolkit';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';

export type RuleReferenceSourceRow = ModelRow<RuleReferenceSourceModel>;

type RuleReferenceSourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

export const fetchRuleReferenceEdges = async (
  side: 'sourceModel' | 'targetModel',
  rows: readonly ModelRow<ModelName>[],
): Promise<RuleReferenceSourceEdgeRow[]> => {
  const edges: RuleReferenceSourceEdgeRow[] = [];
  for (const rowChunk of chunk(rows, HOOK_FETCH_CHUNK_SIZE)) {
    edges.push(
      ...((await db.ruleReference.findMany({
        where: wherePolymorphicPartyIsOneOf('RuleReference', side, rowChunk),
      })) as RuleReferenceSourceEdgeRow[]),
    );
  }
  return edges;
};
