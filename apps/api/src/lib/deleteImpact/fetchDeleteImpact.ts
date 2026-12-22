/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment, feature:email
 */
import { db, type ModelName } from '@template/db';
import { fetchDegradedRuleSourceCounts } from '#/hooks/ruleReference/fetchDegradedRuleSourceCounts';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import type { DeleteImpact } from '#/lib/deleteImpact/deleteImpactSchema';
import { fetchCascadeImpact } from '#/lib/deleteImpact/fetchCascadeImpact';
import { fetchSurvivingReferenceCounts } from '#/lib/deleteImpact/fetchSurvivingReferenceCounts';

export const fetchDeleteImpact = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
): Promise<DeleteImpact> =>
  db.withoutDeleted(async () => {
    const { removed, closed, removedRowsByModel, removedIdsByModel } = await fetchCascadeImpact(
      rootModel,
      rootRow,
    );
    const [degraded, references] = await Promise.all([
      fetchDegradedRuleSourceCounts(removedIdsByModel),
      fetchSurvivingReferenceCounts(removedRowsByModel, removedIdsByModel),
    ]);
    return { removed, closed, degraded, references };
  });
