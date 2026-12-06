/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import {
  hasDeletedAt,
  isHardDeletedOnTombstone,
  isSkippedOnRevive,
  modelNames,
} from '@template/db';
import { uniq } from 'lodash-es';
import { childRelations } from '#/hooks/softDeleteCascade/childRelations';
import { isClosedOnParentDelete } from '#/hooks/softDeleteCascade/closeOnParentDelete';

export const isRevivableModel = (model: string): boolean =>
  hasDeletedAt(model) &&
  !isHardDeletedOnTombstone(model) &&
  !isSkippedOnRevive(model) &&
  !isClosedOnParentDelete(model);

const revivableChildModels = (model: string): string[] =>
  uniq(
    childRelations(model)
      .map((child) => child.model)
      .filter(isRevivableModel),
  ).sort();

type ReviveGraph = {
  order: readonly string[];
  cycle: readonly string[] | null;
};

let reviveGraphCache: ReviveGraph | undefined;

// Single cached 3-color DFS over all revivable models: computes both the global
// parents-before-children topological order (reverse post-order) and any cycle (including
// self-relations) in one pass.
const reviveGraph = (): ReviveGraph => {
  if (reviveGraphCache) return reviveGraphCache;

  const nodes = modelNames.filter(isRevivableModel).sort();
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const postOrder: string[] = [];
  let cycle: readonly string[] | null = null;

  const visit = (node: string, path: string[]): void => {
    visiting.add(node);
    for (const next of revivableChildModels(node)) {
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

  reviveGraphCache = { order: postOrder.reverse(), cycle };
  return reviveGraphCache;
};

export const reviveOrder = (): readonly string[] => reviveGraph().order;

export const reviveGraphCycle = (): readonly string[] | null => reviveGraph().cycle;
