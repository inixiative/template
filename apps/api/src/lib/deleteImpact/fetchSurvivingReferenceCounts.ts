/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db } from '@template/db';
import { cascadeExemptRelations } from '#/hooks/softDeleteCascade/childRelations';
import { type CascadeRow, fkWhere, parentsWhere } from '#/hooks/softDeleteCascade/fkWhere';
import { EXCLUDED_IMPACT_MODELS } from '#/lib/deleteImpact/excludedImpactModels';

export const fetchSurvivingReferenceCounts = async (
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Promise<Record<string, number>> => {
  const referenceClausesByModel = new Map<string, Record<string, unknown>[]>();
  for (const [targetModel, rows] of removedRowsByModel) {
    for (const relation of cascadeExemptRelations(targetModel)) {
      if (EXCLUDED_IMPACT_MODELS.has(relation.model)) continue;
      const clause = fkWhere(relation, rows);
      if (!clause) continue;
      const list = referenceClausesByModel.get(relation.model) ?? [];
      list.push(clause);
      referenceClausesByModel.set(relation.model, list);
    }
  }

  const references: Record<string, number> = {};
  for (const referenceModel of [...referenceClausesByModel.keys()].sort()) {
    const clauses = referenceClausesByModel.get(referenceModel) ?? [];
    const referenceWhere = orWhere(clauses);
    const parentRemovedWhere = parentsWhere(referenceModel, removedRowsByModel);

    const where = parentRemovedWhere
      ? andWhere([referenceWhere, { NOT: parentRemovedWhere }])
      : referenceWhere;
    const count = (await db.delegate(referenceModel).count({ where })) as number;
    if (count > 0) references[referenceModel] = count;
  }

  return references;
};
