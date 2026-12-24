/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { db, isRuleReferenceableModel, type ModelName } from '@template/db';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { uniq } from 'es-toolkit';
import { isRuleReferenceSourceModel } from '#/hooks/ruleReference/surfaces';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import { cascadeExemptRelations, childRelations } from '#/hooks/softDeleteCascade/childRelations';
import { fetchRowsToClose } from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { type CascadeRow, parentsWhere } from '#/hooks/softDeleteCascade/fkWhere';
import { cascadeOrder } from '#/hooks/softDeleteCascade/reviveGraph';
import { EXCLUDED_IMPACT_MODELS } from '#/lib/deleteImpact/excludedImpactModels';

const requiredFieldsForModel = (model: string): readonly string[] | null => {
  const children = childRelations(model).filter(
    (child) => childDeleteAction(child.model).kind !== 'leave',
  );
  const exempt = cascadeExemptRelations(model);
  const needsRows =
    children.length > 0 ||
    exempt.length > 0 ||
    isRuleReferenceableModel(model) ||
    isRuleReferenceSourceModel(model);

  return needsRows
    ? uniq([
        'id',
        ...children.flatMap((child) => child.toFields),
        ...exempt.flatMap((relation) => relation.toFields),
      ])
    : null;
};

type CascadeImpact = {
  removed: Record<string, number>;
  closed: Record<string, number>;
  removedRowsByModel: Map<string, CascadeRow[]>;
};

export const fetchCascadeImpact = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
): Promise<CascadeImpact> => {
  const removedRowsByModel = new Map<string, CascadeRow[]>([[rootModel, [rootRow]]]);
  const removed: Record<string, number> = {};
  const closed: Record<string, number> = {};

  for (const model of cascadeOrder()) {
    if (model === rootModel) continue;
    const where = parentsWhere(model, removedRowsByModel);
    if (!where) continue;

    const action = childDeleteAction(model);
    if (action.kind === 'close') {
      const count = (await fetchRowsToClose(model, where, action.rule)).length;
      if (count > 0) closed[model] = count;
      continue;
    }

    const fields = requiredFieldsForModel(model);
    if (!fields) {
      if (EXCLUDED_IMPACT_MODELS.has(model)) continue;
      const count = (await db.delegate(model).count({ where })) as number;
      if (count > 0) removed[model] = count;
      continue;
    }

    const select = recordFromKeys(fields, () => true as const);
    const rows = (await db.delegate(model).findMany({ where, select })) as CascadeRow[];
    if (!rows.length) continue;

    if (!EXCLUDED_IMPACT_MODELS.has(model)) removed[model] = rows.length;
    removedRowsByModel.set(model, rows);
  }

  return { removed, closed, removedRowsByModel };
};
