/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma
 */
import { db, isRuleReferenceableModel, type ModelName } from '@template/db';
import { keyBy, mapValues, uniq } from 'lodash-es';
import { isRuleReferenceSourceModel } from '#/hooks/ruleReference/surfaces';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import { cascadeExemptRelations, childRelations } from '#/hooks/softDeleteCascade/childRelations';
import { fetchRowsToClose } from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { type CascadeRow, parentsWhere } from '#/hooks/softDeleteCascade/fkWhere';
import { cascadeOrder } from '#/hooks/softDeleteCascade/reviveGraph';

/**
 * Hard-deleted derived/placement/delivery-log models omitted from user-facing `removed` counts.
 * Traversal still walks every cascading model so `removedIdsByModel` stays complete.
 */
const EXCLUDED_IMPACT_MODELS: ReadonlySet<string> = new Set([
  'ArtifactAncestor',
  'ArtifactEffectivePermission',
  'ArtifactPlacement',
  'RuleReference',
  'WebhookEvent',
]);

const requiredFieldsCache = new Map<string, readonly string[] | null>();

const requiredFieldsForModel = (model: string): readonly string[] | null => {
  if (requiredFieldsCache.has(model)) return requiredFieldsCache.get(model) ?? null;

  const children = childRelations(model).filter(
    (child) => childDeleteAction(child.model).kind !== 'leave',
  );
  const exempt = cascadeExemptRelations(model);
  const needsRows =
    children.length > 0 ||
    exempt.length > 0 ||
    isRuleReferenceableModel(model) ||
    isRuleReferenceSourceModel(model);

  const fields = needsRows
    ? uniq([
        'id',
        ...children.flatMap((child) => [...child.toFields]),
        ...exempt.flatMap((relation) => [...relation.toFields]),
      ])
    : null;
  requiredFieldsCache.set(model, fields);
  return fields;
};

const fetchAllMatchingRows = async (
  model: string,
  where: Record<string, unknown>,
  fields: readonly string[],
): Promise<CascadeRow[]> => {
  const select = mapValues(keyBy(fields), () => true as const);
  const rows: CascadeRow[] = [];
  let cursorId: string | undefined;

  for (;;) {
    const page = (await db.delegate(model).findMany({
      where,
      select,
      orderBy: { id: 'asc' },
      take: HOOK_FETCH_CHUNK_SIZE,
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    })) as CascadeRow[];
    rows.push(...page);
    if (page.length < HOOK_FETCH_CHUNK_SIZE) break;
    cursorId = page[page.length - 1]?.id as string | undefined;
    if (!cursorId) break;
  }

  return rows;
};

export type CascadeImpact = {
  removed: Record<string, number>;
  closed: Record<string, number>;
  removedRowsByModel: Map<string, CascadeRow[]>;
  removedIdsByModel: Map<string, Set<string>>;
};

export const fetchCascadeCounts = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
): Promise<CascadeImpact> => {
  const removedRowsByModel = new Map<string, CascadeRow[]>([[rootModel, [rootRow]]]);
  const removedIdsByModel = new Map<string, Set<string>>([[rootModel, new Set([rootRow.id])]]);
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

    const rows = await fetchAllMatchingRows(model, where, fields);
    if (!rows.length) continue;

    if (!EXCLUDED_IMPACT_MODELS.has(model)) removed[model] = rows.length;
    removedRowsByModel.set(model, rows);
    removedIdsByModel.set(
      model,
      new Set(rows.flatMap((row) => (typeof row.id === 'string' ? [row.id] : []))),
    );
  }

  return { removed, closed, removedRowsByModel, removedIdsByModel };
};
