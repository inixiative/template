/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { modelOf } from '@inixiative/field-map';
import {
  hasDeletedAt,
  isArmColumns,
  isHardDeletedOnTombstone,
  isSkippedOnRevive,
  type ModelName,
  modelNames,
  polymorphismConfigForModel,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { groupBy, uniq } from 'lodash-es';
import { CASCADE_EXEMPT } from '#/hooks/softDeleteCascade/cascadeExempt';
import { isClosedOnParentDelete } from '#/hooks/softDeleteCascade/closeOnParentDelete';

export type ChildRelation = {
  model: string;
  field: string;
  hasDeletedAt: boolean;
  fromFields: readonly string[];
  toFields: readonly string[];
  arm: Record<string, string>;
};

export type ParentRelation = {
  parentModel: string;
  field: string;
  hasDeletedAt: boolean;
  fromFields: readonly string[];
  toFields: readonly string[];
  arm: Record<string, string>;
};

// why: a member arm's keys are a prefix of a deeper arm's (OrganizationUser of SpaceUser), so the relation alone over-reaches.
const armOf = (
  child: ModelName,
  parent: string,
  fromFields: readonly string[],
): Record<string, string> => {
  const axis = polymorphismConfigForModel(child)?.axes.find(
    (candidate) =>
      parent in candidate.fkMap && isArmColumns(child, candidate.field, parent, fromFields),
  );
  return axis ? { [axis.field]: parent } : {};
};

const childCache = new Map<string, ChildRelation[]>();

export const childRelations = (model: string): ChildRelation[] => {
  const cached = childCache.get(model);
  if (cached) return cached;

  const children = modelNames.flatMap((child) =>
    Object.entries(modelOf(prismaMap, child)?.fields ?? {}).flatMap(([field, def]) => {
      if (
        def.kind !== 'object' ||
        def.type !== model ||
        !def.fromFields?.length ||
        !def.toFields?.length
      )
        return [];
      if (CASCADE_EXEMPT[child]?.includes(field)) return [];
      return [
        {
          model: child,
          field,
          hasDeletedAt: hasDeletedAt(child),
          fromFields: def.fromFields,
          toFields: def.toFields,
          arm: armOf(child, model, def.fromFields),
        },
      ];
    }),
  );

  childCache.set(model, children);
  return children;
};

let parentCache: Record<string, ParentRelation[]> | undefined;

const parentRelationsByChild = (): Record<string, ParentRelation[]> => {
  const edges = modelNames.flatMap((parentModel) => {
    const parentHasDeletedAt = hasDeletedAt(parentModel);
    return childRelations(parentModel).map((child) => ({
      childModel: child.model,
      relation: {
        parentModel,
        field: child.field,
        hasDeletedAt: parentHasDeletedAt,
        fromFields: child.fromFields,
        toFields: child.toFields,
        arm: child.arm,
      },
    }));
  });
  const grouped = groupBy(edges, 'childModel');
  return Object.fromEntries(
    Object.entries(grouped).map(([childModel, items]) => [
      childModel,
      items.map((item) => item.relation),
    ]),
  );
};

export const parentRelations = (model: string): ParentRelation[] => {
  if (!parentCache) parentCache = parentRelationsByChild();
  return parentCache[model] ?? [];
};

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

// Parked (Aron, 2026-07-11): this is a latent generic schema-graph walker
// (write-time twin of whereWalker's query traversal). On a third traversal
// use-case, extract to packages/db instead of writing another one.
