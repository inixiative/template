/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses feature:segment, feature:email
 */
import {
  db,
  isRuleReferenceableModel,
  type ModelName,
  type RuleReferenceRow,
  ruleReferenceTargetState,
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { referenceKey } from '@template/shared/rules';
import { chunk } from 'lodash-es';
import { fetchPreexistingDegradedRuleSourceKeys } from '#/hooks/ruleReference/fetchPreexistingDegradedRuleSourceKeys';
import {
  RULE_REFERENCE_SURFACES,
  type RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/surfaces';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';

type SourceEdgeRow = RuleReferenceRow & {
  sourceModel: RuleReferenceSourceModel;
  sourceId: string;
};

const addSource = (
  map: Map<RuleReferenceSourceModel, Set<string>>,
  removedKeys: ReadonlySet<string>,
  model: RuleReferenceSourceModel,
  id: string,
): boolean => {
  if (removedKeys.has(referenceKey({ model, id }))) return false;
  let ids = map.get(model);
  if (!ids) {
    ids = new Set();
    map.set(model, ids);
  }
  if (ids.has(id)) return false;
  ids.add(id);
  return true;
};

const fetchDirectReferencingSources = async (
  targets: readonly { model: ModelName; id: string }[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const sources: RuleReferenceSurfaceSource[] = [];
  for (const targetChunk of chunk(targets, HOOK_FETCH_CHUNK_SIZE)) {
    const edges = (await db.ruleReference.findMany({
      where: {
        targetDeletedAt: null,
        ...wherePolymorphicSideIsOneOf('RuleReference', 'targetModel', targetChunk),
      },
    })) as SourceEdgeRow[];
    for (const edge of edges) {
      if (ruleReferenceTargetState(edge) === 'existing') {
        sources.push({ model: edge.sourceModel, id: edge.sourceId });
      }
    }
  }
  return sources;
};

const propagateDegradation = async (
  propagation: 'ruleReference' | 'emailComponentEmbed',
  seedsByModel: ReadonlyMap<RuleReferenceSourceModel, ReadonlySet<string>>,
  reachedByModel: Map<RuleReferenceSourceModel, Set<string>>,
  removedKeys: ReadonlySet<string>,
): Promise<Map<RuleReferenceSourceModel, Set<string>>> => {
  const newlyAddedByModel = new Map<RuleReferenceSourceModel, Set<string>>();
  let frontier: { model: RuleReferenceSourceModel; ids: string[] }[] = [];

  for (const [model, ids] of seedsByModel) {
    if (RULE_REFERENCE_SURFACES[model].degradationPropagation === propagation && ids.size) {
      frontier.push({ model, ids: [...ids] });
    }
  }

  while (frontier.length) {
    const nextByModel = new Map<RuleReferenceSourceModel, string[]>();
    for (const { model, ids } of frontier) {
      const fetchDependents = RULE_REFERENCE_SURFACES[model].fetchDegradedDependents;
      if (!fetchDependents) continue;
      for (const dependent of await fetchDependents(ids)) {
        if (!addSource(reachedByModel, removedKeys, dependent.model, dependent.id)) continue;
        addSource(newlyAddedByModel, removedKeys, dependent.model, dependent.id);
        if (RULE_REFERENCE_SURFACES[dependent.model].degradationPropagation === propagation) {
          const list = nextByModel.get(dependent.model) ?? [];
          list.push(dependent.id);
          nextByModel.set(dependent.model, list);
        }
      }
    }
    frontier = [...nextByModel].map(([model, ids]) => ({ model, ids }));
  }

  return newlyAddedByModel;
};

const subtractKeys = (
  sourcesByModel: Map<RuleReferenceSourceModel, Set<string>>,
  excludedKeys: ReadonlySet<string>,
): void => {
  for (const [model, ids] of sourcesByModel) {
    for (const id of ids) {
      if (excludedKeys.has(referenceKey({ model, id }))) ids.delete(id);
    }
    if (!ids.size) sourcesByModel.delete(model);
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

    const reachedByModel = new Map<RuleReferenceSourceModel, Set<string>>();
    for (const source of await fetchDirectReferencingSources(targets)) {
      addSource(reachedByModel, removedKeys, source.model, source.id);
    }
    if (!reachedByModel.size) return {};

    await propagateDegradation('ruleReference', reachedByModel, reachedByModel, removedKeys);
    subtractKeys(reachedByModel, await fetchPreexistingDegradedRuleSourceKeys(reachedByModel));

    // Only newly degraded EmailComponents propagate to embedding components/templates.
    const newlyReachedByEmbed = await propagateDegradation(
      'emailComponentEmbed',
      reachedByModel,
      reachedByModel,
      removedKeys,
    );
    if (newlyReachedByEmbed.size) {
      subtractKeys(
        reachedByModel,
        await fetchPreexistingDegradedRuleSourceKeys(newlyReachedByEmbed),
      );
    }

    const counts: Record<string, number> = {};
    for (const model of [...reachedByModel.keys()].sort()) {
      const size = reachedByModel.get(model)?.size ?? 0;
      if (size > 0) counts[model] = size;
    }
    return counts;
  });
