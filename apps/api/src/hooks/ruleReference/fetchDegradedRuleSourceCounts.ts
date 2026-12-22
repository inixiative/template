/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses feature:segment, feature:email
 */
import { db, isRuleReferenceableModel, type ModelName } from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import { fetchReferencingSources } from '#/hooks/ruleReference/fetchReferencingSources';
import { RULE_REFERENCE_SURFACES } from '#/hooks/ruleReference/surfaces';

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

const fetchPropagatedDegradedSources = async (
  candidatesByModel: Map<RuleReferenceSourceModel, Set<string>>,
  removedKeys: ReadonlySet<string>,
): Promise<void> => {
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
};

export const fetchDegradedRuleSourceCounts = async (
  removedIdsByModel: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<Record<string, number>> =>
  db.withoutDeleted(async () => {
    const removedKeys = new Set<string>();
    const targets: { model: ModelName; id: string }[] = [];
    for (const [model, ids] of removedIdsByModel) {
      for (const id of ids) {
        removedKeys.add(referenceKey({ model, id }));
        if (isRuleReferenceableModel(model)) targets.push({ model: model as ModelName, id });
      }
    }
    if (!targets.length) return {};

    const candidatesByModel = new Map<RuleReferenceSourceModel, Set<string>>();
    for (const source of await fetchReferencingSources(targets)) {
      addCandidate(candidatesByModel, removedKeys, source.model, source.id);
    }
    if (!candidatesByModel.size) return {};

    await fetchPropagatedDegradedSources(candidatesByModel, removedKeys);

    const counts: Record<string, number> = {};
    for (const model of [...candidatesByModel.keys()].sort()) {
      const candidateIds = [...(candidatesByModel.get(model) ?? [])];
      if (!candidateIds.length) continue;
      const newlyDegraded = await RULE_REFERENCE_SURFACES[model].fetchNewlyDegradedIds(
        candidateIds,
        removedKeys,
      );
      if (newlyDegraded.size > 0) counts[model] = newlyDegraded.size;
    }
    return counts;
  });
