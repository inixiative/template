/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { modelOf } from '@inixiative/field-map';
import {
  andWhere,
  describeRule,
  executePrismaPlan,
  getLensRoot,
  type LensNarrowing,
  projectLens,
  toPrisma,
} from '@inixiative/json-rules';
import { db, walkWhere } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { makeError } from '#/lib/errors';

type PlanStep = {
  operation: string;
  model?: string;
  args?: { by?: string[]; where?: Record<string, unknown> };
};

// Count-operator plans group the related model by its FK back to the visit's
// model. The subquery is correct unscoped (the id-set is ANDed with the
// caller's where anyway) but would scan globally — fold the caller's scope in
// through the back-relation so the scan stays inside it. Root visits only:
// that's whose rows `scope` describes.
const scopePlan = (
  plan: { steps: unknown[] },
  rootModel: string,
  scope: Record<string, unknown>,
) => {
  const step = plan.steps[0] as PlanStep;
  const fk = step.args?.by?.[0];
  if (!step.model || !fk || !step.args) return;
  const back = Object.entries(modelOf(prismaMap, step.model)?.fields ?? {}).find(
    ([, def]) => def.kind === 'object' && def.type === rootModel && def.fromFields?.includes(fk),
  );
  if (!back) return;
  step.args.where = step.args.where
    ? andWhere([step.args.where, { [back[0]]: scope }])
    : { [back[0]]: scope };
};

// Bridge conditions cross into another source and can never run inside the
// query — 'throw' (paginate: a paginated where must be complete) or 'defer'
// (non-paginated consumers over-fetch and post-filter via narrowRule).
export type LensWhereOptions = { bridges?: 'throw' | 'defer' };

// Every narrowing where — the root visit keys to '' — compiled per visit.
// Plain rules compile directly; count-operator rules execute their query plan
// down to an id-set filter; open groups compile to an empty where and
// contribute nothing.
const visitWheres = async (
  filterLens: LensNarrowing,
  bridges: 'throw' | 'defer',
  rootScope: Record<string, unknown>,
): Promise<Map<string, Record<string, unknown>[]>> => {
  const lens = getLensRoot(filterLens);
  const rootKey = lens.model;
  const wheres = new Map<string, Record<string, unknown>[]>();
  for (const [key, visit] of Object.entries(projectLens(filterLens))) {
    if (!visit.whereClauses.length) continue;
    const clauses: Record<string, unknown>[] = [];
    for (const clause of visit.whereClauses) {
      if (describeRule(clause, lens).bridgesCrossed) {
        if (bridges === 'throw') {
          throw makeError({
            status: 500,
            message: `Narrowing where at '${key}' is a bridge condition — not expressible in a paginated query`,
          });
        }
        continue;
      }
      const plan = toPrisma(clause, { map: lens, mapName: visit.mapName, model: visit.model });
      const step = plan.steps[0];
      let where: Record<string, unknown>;
      if (plan.steps.length === 1 && step && 'where' in step && !step.refs?.length) {
        where = step.where;
      } else {
        if (key === rootKey && plan.steps.length > 1) scopePlan(plan, visit.model, rootScope);
        where = await executePrismaPlan(plan, db as never);
      }
      if (Object.keys(where).length > 0) clauses.push(where);
    }
    if (clauses.length) wheres.set(key === rootKey ? '' : key.slice(rootKey.length + 1), clauses);
  }
  return wheres;
};

// A where declared on any lens node applies wherever the query is at that
// node: the root where colors every row, a relation-node where colors every
// traversal of that relation. Applied for superadmin too — narrowing is
// authorization, not visibility.
export const applyFilterLensWheresToPrismaWhere = async (
  filterLens: LensNarrowing,
  where: Record<string, unknown>,
  options?: LensWhereOptions,
): Promise<Record<string, unknown>> => {
  const wheres = await visitWheres(filterLens, options?.bridges ?? 'throw', where);
  if (!wheres.size) return where;
  return walkWhere(getLensRoot(filterLens).model, where, ({ path }) => wheres.get(path) ?? []);
};
