/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { db, wherePolymorphicSideIsOneOf } from '@template/db';
import { chunk } from 'lodash-es';
import type {
  RuleReferenceSourceEdgeRow,
  RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';

export const fetchOutboundEdgesForSources = async (
  sources: readonly RuleReferenceSurfaceSource[],
): Promise<RuleReferenceSourceEdgeRow[]> => {
  const edges: RuleReferenceSourceEdgeRow[] = [];
  for (const sourceChunk of chunk(sources, HOOK_FETCH_CHUNK_SIZE)) {
    edges.push(
      ...((await db.ruleReference.findMany({
        where: wherePolymorphicSideIsOneOf('RuleReference', 'sourceModel', sourceChunk),
      })) as RuleReferenceSourceEdgeRow[]),
    );
  }
  return edges;
};
