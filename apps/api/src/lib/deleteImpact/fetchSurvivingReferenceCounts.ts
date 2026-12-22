/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db } from '@template/db';
import { cascadeExemptImpactOf } from '#/hooks/softDeleteCascade/cascadeExempt';
import { cascadeExemptRelations } from '#/hooks/softDeleteCascade/childRelations';
import { type CascadeRow, fkWhere, parentsWhere } from '#/hooks/softDeleteCascade/fkWhere';

export const fetchSurvivingReferenceCounts = async (
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
  removedIdsByModel: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<Record<string, number>> => {
  const referenceClausesByModel = new Map<string, Record<string, unknown>[]>();
  for (const [targetModel, rows] of removedRowsByModel) {
    if (!rows.length) continue;
    for (const relation of cascadeExemptRelations(targetModel)) {
      if (cascadeExemptImpactOf(relation.model) !== 'survivingReference') continue;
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
    const ownRemovedIds = [...(removedIdsByModel.get(referenceModel) ?? [])];
    if (ownRemovedIds.length) removedClauses.push({ id: { in: ownRemovedIds } });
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
