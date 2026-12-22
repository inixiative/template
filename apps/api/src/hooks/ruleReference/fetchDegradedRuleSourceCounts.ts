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
  for (const source of initialSources) {
    addCandidate(candidatesByModel, removedKeys, source.model, source.id);
  }

  let frontier: { model: RuleReferenceSourceModel; ids: string[] }[] = [];
  for (const [model, ids] of candidatesByModel) {
    if (RULE_REFERENCE_SURFACES[model].fetchCandidateDependents && ids.size) {
      frontier.push({ model, ids: [...ids] });
    }
  }

  while (frontier.length) {
    const nextByModel = new Map<RuleReferenceSourceModel, string[]>();
    for (const { model, ids } of frontier) {
      const fetchDependents = RULE_REFERENCE_SURFACES[model].fetchCandidateDependents;
      if (!fetchDependents) continue;
      for (const dependent of await fetchDependents(ids)) {
        if (!addCandidate(candidatesByModel, removedKeys, dependent.model, dependent.id)) continue;
        if (RULE_REFERENCE_SURFACES[dependent.model].fetchCandidateDependents) {
          const list = nextByModel.get(dependent.model) ?? [];
          list.push(dependent.id);
          nextByModel.set(dependent.model, list);
        }
      }
    }
    frontier = [...nextByModel].map(([model, ids]) => ({ model, ids }));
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
  if (!candidatesByModel.size) return {};

  const ctx = makeRuleDegradationContext(removedKeys);
  const counts: Record<string, number> = {};
  for (const model of [...candidatesByModel.keys()].sort()) {
    const candidateIds = [...(candidatesByModel.get(model) ?? [])];
    if (!candidateIds.length) continue;
    const newlyDegraded = await RULE_REFERENCE_SURFACES[model].fetchNewlyDegradedIds(
      candidateIds,
      ctx,
    );
    if (newlyDegraded.size > 0) counts[model] = newlyDegraded.size;
  }
  return counts;
};
