/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment
 */
import { db, type ModelName } from '@template/db';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import type { DeleteImpact } from '#/lib/deleteImpact/deleteImpactSchema';
import { fetchCascadeImpact } from '#/lib/deleteImpact/fetchCascadeImpact';
import { fetchDegradedRuleSourceCounts } from '#/lib/deleteImpact/fetchDegradedRuleSourceCounts';
import { fetchSurvivingReferenceCounts } from '#/lib/deleteImpact/fetchSurvivingReferenceCounts';

export const fetchDeleteImpact = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
): Promise<DeleteImpact> =>
  db.withoutDeleted(async () => {
    const { removed, closed, removedRowsByModel } = await fetchCascadeImpact(rootModel, rootRow);
    const [degraded, references] = await Promise.all([
      fetchDegradedRuleSourceCounts(removedRowsByModel),
      fetchSurvivingReferenceCounts(removedRowsByModel),
    ]);
    return { removed, closed, degraded, references };
  });
