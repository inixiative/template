/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses feature:segment, feature:email
 */
import { isRuleReferenceableModel, type ModelName } from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import {
  fetchReferencingSources,
  type RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import { makeRuleDegradationContext } from '#/hooks/ruleReference/makeRuleDegradationContext';
import { RULE_REFERENCE_SURFACES } from '#/hooks/ruleReference/surfaces';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';

const addCandidate = (
  candidatesByModel: Map<RuleReferenceSourceModel, Set<string>>,
  removedKeys: ReadonlySet<string>,
  model: RuleReferenceSourceModel,
  id: string,
): boolean => {
  if (removedKeys.has(referenceKey({ model, id }))) return false;
  let ids = candidatesByModel.get(model);
  if (!ids) {
    ids = new Set();
    candidatesByModel.set(model, ids);
  }
  if (ids.has(id)) return false;
  ids.add(id);
  return true;
};

const fetchCandidateDependentClosure = async (
  initialSources: readonly RuleReferenceSurfaceSource[],
  removedKeys: ReadonlySet<string>,
): Promise<Map<RuleReferenceSourceModel, Set<string>>> => {
  const candidatesByModel = new Map<RuleReferenceSourceModel, Set<string>>();
  let frontier = new Map<RuleReferenceSourceModel, string[]>();

  const enqueue = (model: RuleReferenceSourceModel, id: string) => {
    if (!addCandidate(candidatesByModel, removedKeys, model, id)) return;
    const list = frontier.get(model) ?? [];
    list.push(id);
    frontier.set(model, list);
  };

  for (const source of initialSources) enqueue(source.model, source.id);

  while (frontier.size) {
    const current = frontier;
    frontier = new Map();
    for (const [model, ids] of current) {
      const fetchDependents = RULE_REFERENCE_SURFACES[model].fetchCandidateDependents;
      if (!fetchDependents) continue;
      for (const dependent of await fetchDependents(ids)) {
        // why: each surface's fetchCandidateDependents returns its own transitive closure, so only cross-model hops re-enqueue.
        if (dependent.model === model) {
          addCandidate(candidatesByModel, removedKeys, dependent.model, dependent.id);
        } else {
          enqueue(dependent.model, dependent.id);
        }
      }
    }
  }

  return candidatesByModel;
};

export const fetchDegradedRuleSourceCounts = async (
  removedRowsByModel: ReadonlyMap<string, CascadeRow[]>,
): Promise<Record<string, number>> => {
  const removedKeys = new Set<string>();
  const targets: { model: ModelName; id: string }[] = [];
  for (const [model, rows] of removedRowsByModel) {
    for (const row of rows) {
      if (typeof row.id !== 'string') continue;
      removedKeys.add(referenceKey({ model, id: row.id }));
      if (isRuleReferenceableModel(model)) targets.push({ model: model as ModelName, id: row.id });
    }
  }
  if (!targets.length) return {};

  const initialSources = await fetchReferencingSources(targets);
  if (!initialSources.length) return {};

  const candidatesByModel = await fetchCandidateDependentClosure(initialSources, removedKeys);
  const ctx = makeRuleDegradationContext(removedKeys);
  const counts: Record<string, number> = {};
  for (const model of Object.keys(RULE_REFERENCE_SURFACES) as RuleReferenceSourceModel[]) {
    const candidateIds = candidatesByModel.get(model);
    if (!candidateIds) continue;
    const newlyDegraded = await RULE_REFERENCE_SURFACES[model].fetchNewlyDegradedIds(
      [...candidateIds],
      ctx,
    );
    if (newlyDegraded.size > 0) counts[model] = newlyDegraded.size;
  }
  return counts;
};
