/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db, type ModelName } from '@template/db';
import { cascadeExemptRelations } from '#/hooks/softDeleteCascade/childRelations';
import { type CascadeRow, fkWhere, parentsWhere } from '#/hooks/softDeleteCascade/fkWhere';
import { EXCLUDED_IMPACT_MODELS } from '#/lib/deleteImpact/excludedImpactModels';

export const fetchSurvivingReferenceCounts = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Promise<Record<string, number>> => {
  const referenceClausesByModel = new Map<string, Record<string, unknown>[]>();
  for (const [targetModel, rows] of removedRowsByModel) {
    if (!rows.length) continue;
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
    if (!clauses.length) continue;
    const referenceWhere = orWhere(clauses);

    const removedClauses: Record<string, unknown>[] = [];
    if (referenceModel === rootModel) removedClauses.push({ id: rootRow.id });
    const parentRemovedWhere = parentsWhere(referenceModel, removedRowsByModel);
    if (parentRemovedWhere) removedClauses.push(parentRemovedWhere);

    const where = removedClauses.length
      ? andWhere([referenceWhere, { NOT: orWhere(removedClauses) }])
      : referenceWhere;
    const count = (await db.delegate(referenceModel).count({ where })) as number;
    if (count > 0) references[referenceModel] = count;
  }

  return references;
};
