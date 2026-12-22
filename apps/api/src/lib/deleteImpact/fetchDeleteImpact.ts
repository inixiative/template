/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses infrastructure:prisma, feature:segment
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db, type ModelName, RULE_REFERENCEABLE_MODELS } from '@template/db';
import { uniq } from 'lodash-es';
import { fetchDegradedRuleSources } from '#/hooks/ruleReference/fetchDegradedRuleSources';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import {
  type ChildRelation,
  childRelations,
  exemptRelations,
  parentRelations,
} from '#/hooks/softDeleteCascade/childRelations';
import {
  CLOSE_ON_PARENT_DELETE,
  fetchCloseOnParentDeleteWhere,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { type CascadeRow, fkWhere } from '#/hooks/softDeleteCascade/fkWhere';
import type { DeleteImpact } from '#/lib/deleteImpact/deleteImpactSchema';

/**
 * Safety cap on intermediate rows loaded per model during transitive cascade preview.
 * Leaf models are counted in SQL and never hit this cap; if an intermediate model exceeds it,
 * its own `removed` count is still exact via SQL `count()` and `truncated: true` is returned.
 */
const MAX_TRAVERSAL_ROWS_PER_MODEL = 2000;

/**
 * Derived index/closure/placement/event-log models handled by `softDeleteCascade` that should not
 * clutter user-facing `removed` counts. Every other cascaded domain model is counted automatically.
 */
const INTERNAL_CASCADE_MODELS: ReadonlySet<string> = new Set([
  'ArtifactAncestor',
  'ArtifactEffectivePermission',
  'ArtifactPlacement',
  'RuleReference',
  'WebhookEvent',
]);

const RULE_REFERENCEABLE_SET = new Set<string>(RULE_REFERENCEABLE_MODELS);

const activeChildRelations = (model: string): ChildRelation[] =>
  childRelations(model).filter(
    (child) =>
      childDeleteAction(child.model) !== 'leave' && !INTERNAL_CASCADE_MODELS.has(child.model),
  );

const nonRuleExemptRelations = (model: string): ChildRelation[] =>
  exemptRelations(model).filter((relation) => relation.model !== 'RuleReference');

type CascadeGraph = {
  order: string[];
  incomingByChild: Map<string, { parentModel: string; relation: ChildRelation }[]>;
  requiredFieldsByModel: Map<string, string[]>;
};

const buildCascadeGraph = (rootModel: string): CascadeGraph => {
  const incomingByChild = new Map<string, { parentModel: string; relation: ChildRelation }[]>();
  const requiredFieldsByModel = new Map<string, string[]>();
  const visited = new Set<string>([rootModel]);
  const queue = [rootModel];

  while (queue.length) {
    const parentModel = queue.shift()!;
    const children = activeChildRelations(parentModel);
    const exempt = nonRuleExemptRelations(parentModel);
    const fields = uniq([
      'id',
      ...children.flatMap((child) => [...child.toFields]),
      ...exempt.flatMap((relation) => [...relation.toFields]),
    ]);
    if (children.length || exempt.length || RULE_REFERENCEABLE_SET.has(parentModel)) {
      requiredFieldsByModel.set(parentModel, fields);
    }
    for (const relation of children) {
      const action = childDeleteAction(relation.model);
      const list = incomingByChild.get(relation.model) ?? [];
      list.push({ parentModel, relation });
      incomingByChild.set(relation.model, list);
      if (action !== 'close' && !visited.has(relation.model)) {
        visited.add(relation.model);
        queue.push(relation.model);
      }
    }
  }

  // Topological parents-before-children order so multi-parent diamonds combine parent predicates in one query.
  const inDegree = new Map<string, number>();
  for (const model of visited) inDegree.set(model, 0);
  for (const [child, parents] of incomingByChild) {
    inDegree.set(child, new Set(parents.map((edge) => edge.parentModel)).size);
  }

  const ready = [...inDegree.entries()]
    .filter(([, degree]) => degree === 0)
    .map(([model]) => model)
    .sort();
  const order: string[] = [];
  const emitted = new Set<string>();

  while (ready.length) {
    const current = ready.shift()!;
    order.push(current);
    emitted.add(current);
    for (const [child, parents] of incomingByChild) {
      if (emitted.has(child)) continue;
      if (parents.some((edge) => edge.parentModel === current)) {
        const nextDegree = (inDegree.get(child) ?? 1) - 1;
        inDegree.set(child, nextDegree);
        if (nextDegree === 0) ready.push(child);
      }
    }
    ready.sort();
  }

  for (const model of [...incomingByChild.keys()].sort()) {
    if (!emitted.has(model)) order.push(model);
  }

  return { order, incomingByChild, requiredFieldsByModel };
};

const selectObject = (fields: readonly string[]): Record<string, true> => {
  const select: Record<string, true> = {};
  for (const field of fields) select[field] = true;
  return select;
};

const combineClauses = (clauses: Record<string, unknown>[]): Record<string, unknown> | null => {
  if (!clauses.length) return null;
  return clauses.length === 1 ? clauses[0]! : orWhere(clauses);
};

const fetchSurvivingReferences = async (
  doomedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
  doomedIdsByModel: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<Record<string, number>> => {
  const exemptClausesByModel = new Map<string, Record<string, unknown>[]>();
  for (const [targetModel, rows] of doomedRowsByModel) {
    if (!rows.length) continue;
    for (const relation of nonRuleExemptRelations(targetModel)) {
      const clause = fkWhere(relation, rows);
      if (!clause) continue;
      const list = exemptClausesByModel.get(relation.model) ?? [];
      list.push(clause);
      exemptClausesByModel.set(relation.model, list);
    }
  }

  const references: Record<string, number> = {};
  for (const exemptModel of [...exemptClausesByModel.keys()].sort()) {
    const exemptWhere = combineClauses(exemptClausesByModel.get(exemptModel) ?? []);
    if (!exemptWhere) continue;

    // Exclude rows that are themselves removed by this cascade (either directly or via an owned parent).
    const dyingClauses: Record<string, unknown>[] = [];
    const ownDoomedIds = [...(doomedIdsByModel.get(exemptModel) ?? [])];
    if (ownDoomedIds.length) dyingClauses.push({ id: { in: ownDoomedIds } });
    for (const parent of parentRelations(exemptModel)) {
      const parentRows = doomedRowsByModel.get(parent.parentModel);
      if (!parentRows?.length) continue;
      const clause = fkWhere(parent, parentRows);
      if (clause) dyingClauses.push(clause);
    }

    const dyingWhere = combineClauses(dyingClauses);
    const where = dyingWhere ? andWhere([exemptWhere, { NOT: dyingWhere }]) : exemptWhere;
    const count = (await db.delegate(exemptModel).count({ where })) as number;
    if (count > 0) references[exemptModel] = count;
  }

  return references;
};

/**
 * Previews what deleting `rootRow` of `rootModel` will do across:
 * - `removed`: not-deleted user-facing descendants tombstoned or hard-deleted by `softDeleteCascade`
 * - `closed`: not-deleted rows closed by `CLOSE_ON_PARENT_DELETE` (e.g. open `Inquiry` canceled)
 * - `degraded`: surviving rules newly degraded via transitive reverse `RuleReference` traversal
 * - `references`: surviving `CASCADE_EXEMPT` links (`Entitlement` anchors, `ResourceBinding`
 *   source-artifact links, customer-side `CustomerRelationship` links) outside the deleted set
 */
export const fetchDeleteImpact = async (
  rootModel: ModelName,
  rootRow: CascadeRow & { id: string },
): Promise<DeleteImpact> =>
  db.withoutDeleted(async () => {
    const graph = buildCascadeGraph(rootModel);
    const doomedRowsByModel = new Map<string, CascadeRow[]>([[rootModel, [rootRow]]]);
    const doomedIdsByModel = new Map<string, Set<string>>([[rootModel, new Set([rootRow.id])]]);

    const removed: Record<string, number> = {};
    const closed: Record<string, number> = {};
    let truncated = false;

    for (const model of graph.order) {
      if (model === rootModel) continue;
      const incoming = graph.incomingByChild.get(model);
      if (!incoming?.length) continue;

      const clauses: Record<string, unknown>[] = [];
      for (const { parentModel, relation } of incoming) {
        const parentRows = doomedRowsByModel.get(parentModel);
        if (!parentRows?.length) continue;
        const clause = fkWhere(relation, parentRows);
        if (clause) clauses.push(clause);
      }
      const where = combineClauses(clauses);
      if (!where) continue;

      const action = childDeleteAction(model);

      if (action === 'close') {
        const rule = CLOSE_ON_PARENT_DELETE[model];
        if (!rule) continue;
        const closeWhere = await fetchCloseOnParentDeleteWhere(model, rule, where);
        if (!closeWhere) continue;
        const count = (await db.delegate(model).count({ where: closeWhere })) as number;
        if (count > 0) closed[model] = count;
        continue;
      }

      if (action !== 'tombstone' && action !== 'hardDelete') continue;

      const fields = graph.requiredFieldsByModel.get(model);
      if (!fields) {
        const count = (await db.delegate(model).count({ where })) as number;
        if (count > 0) removed[model] = count;
        continue;
      }

      const fetched = (await db.delegate(model).findMany({
        where,
        select: selectObject(fields),
        take: MAX_TRAVERSAL_ROWS_PER_MODEL + 1,
      })) as CascadeRow[];

      let count = fetched.length;
      let kept = fetched;
      if (fetched.length > MAX_TRAVERSAL_ROWS_PER_MODEL) {
        truncated = true;
        kept = fetched.slice(0, MAX_TRAVERSAL_ROWS_PER_MODEL);
        count = (await db.delegate(model).count({ where })) as number;
      }

      if (count > 0) {
        removed[model] = count;
        doomedRowsByModel.set(model, kept);
        doomedIdsByModel.set(
          model,
          new Set(kept.flatMap((row) => (typeof row.id === 'string' ? [row.id] : []))),
        );
      }
    }

    const [degraded, references] = await Promise.all([
      fetchDegradedRuleSources(doomedIdsByModel),
      fetchSurvivingReferences(doomedRowsByModel, doomedIdsByModel),
    ]);

    return {
      removed,
      closed,
      degraded,
      references,
      ...(truncated ? { truncated: true } : {}),
    };
  });
