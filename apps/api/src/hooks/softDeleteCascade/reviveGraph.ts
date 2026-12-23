/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { isSkippedOnRevive, modelNames } from '@template/db';
import { uniq } from 'es-toolkit';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import { childRelations } from '#/hooks/softDeleteCascade/childRelations';

export const isRevivableModel = (model: string): boolean =>
  childDeleteAction(model).kind === 'tombstone' && !isSkippedOnRevive(model);

const isCascadedModel = (model: string): boolean => childDeleteAction(model).kind !== 'leave';

type TopologicalGraph = {
  order: readonly string[];
  cycle: readonly string[] | null;
};

// Single 3-color DFS: computes both parents-before-children topological order (reverse post-order)
// and any cycle (including self-relations) in one pass.
const topologicalGraph = (
  nodes: readonly string[],
  nextModels: (model: string) => readonly string[],
): TopologicalGraph => {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const postOrder: string[] = [];
  let cycle: readonly string[] | null = null;

  const visit = (node: string, path: string[]): void => {
    visiting.add(node);
    for (const next of nextModels(node)) {
      if (cycle) return;
      if (visiting.has(next)) {
        cycle = [...path.slice(path.indexOf(next)), next];
        return;
      }
      if (!visited.has(next)) visit(next, [...path, next]);
    }
    visiting.delete(node);
    visited.add(node);
    postOrder.push(node);
  };

  for (const node of nodes) {
    if (cycle) break;
    if (!visited.has(node)) visit(node, [node]);
  }

  return { order: postOrder.reverse(), cycle };
};

let reviveGraphCache: TopologicalGraph | undefined;
let cascadeGraphCache: TopologicalGraph | undefined;

const reviveGraph = (): TopologicalGraph => {
  if (reviveGraphCache) return reviveGraphCache;
  reviveGraphCache = topologicalGraph(modelNames.filter(isRevivableModel).sort(), (model) =>
    uniq(
      childRelations(model)
        .map((child) => child.model)
        .filter(isRevivableModel),
    ).sort(),
  );
  return reviveGraphCache;
};

const cascadeGraph = (): TopologicalGraph => {
  if (cascadeGraphCache) return cascadeGraphCache;
  cascadeGraphCache = topologicalGraph(modelNames.filter(isCascadedModel).sort(), (model) =>
    childDeleteAction(model).kind === 'close'
      ? []
      : uniq(
          childRelations(model)
            .map((child) => child.model)
            .filter(isCascadedModel),
        ).sort(),
  );
  return cascadeGraphCache;
};

export const reviveOrder = (): readonly string[] => reviveGraph().order;

export const reviveGraphCycle = (): readonly string[] | null => reviveGraph().cycle;

export const cascadeOrder = (): readonly string[] => {
  const graph = cascadeGraph();
  if (graph.cycle) {
    throw new Error(`Cascade graph contains a cycle: ${graph.cycle.join(' -> ')}`);
  }
  return graph.order;
};

export const cascadeGraphCycle = (): readonly string[] | null => cascadeGraph().cycle;
