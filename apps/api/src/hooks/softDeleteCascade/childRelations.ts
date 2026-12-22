/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { modelOf } from '@inixiative/field-map';
import { hasDeletedAt, type ModelName, modelNames } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { polymorphicAxisOfRelation } from '@template/db/registries/polymorphicAxisOfRelation';
import { groupBy, mapValues } from 'lodash-es';
import { CASCADE_EXEMPT } from '#/hooks/softDeleteCascade/cascadeExempt';

export type ChildRelation = {
  model: string;
  field: string;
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
  const axis = polymorphicAxisOfRelation(child, parent, fromFields);
  return axis ? { [axis.field]: parent } : {};
};

type PartitionedInboundRelations = {
  child: ChildRelation[];
  cascadeExempt: ChildRelation[];
};

const relationsCache = new Map<string, PartitionedInboundRelations>();

const inboundRelations = (model: string): PartitionedInboundRelations => {
  const cached = relationsCache.get(model);
  if (cached) return cached;

  const child: ChildRelation[] = [];
  const cascadeExempt: ChildRelation[] = [];

  for (const sourceModel of modelNames) {
    const exemptFields: readonly string[] | undefined =
      CASCADE_EXEMPT[sourceModel as keyof typeof CASCADE_EXEMPT];
    for (const [field, def] of Object.entries(modelOf(prismaMap, sourceModel)?.fields ?? {})) {
      if (
        def.kind !== 'object' ||
        def.type !== model ||
        !def.fromFields?.length ||
        !def.toFields?.length
      )
        continue;
      const relation: ChildRelation = {
        model: sourceModel,
        field,
        fromFields: def.fromFields,
        toFields: def.toFields,
        arm: armOf(sourceModel, model, def.fromFields),
      };
      if (exemptFields?.includes(field)) cascadeExempt.push(relation);
      else child.push(relation);
    }
  }

  const partitioned = { child, cascadeExempt };
  relationsCache.set(model, partitioned);
  return partitioned;
};

export const childRelations = (model: string): ChildRelation[] => inboundRelations(model).child;

export const cascadeExemptRelations = (model: string): ChildRelation[] =>
  inboundRelations(model).cascadeExempt;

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
  return mapValues(groupBy(edges, 'childModel'), (items) => items.map((item) => item.relation));
};

export const parentRelations = (model: string): ParentRelation[] => {
  if (!parentCache) parentCache = parentRelationsByChild();
  return parentCache[model] ?? [];
};

// Parked (Aron, 2026-07-11): this is a latent generic schema-graph walker
// (write-time twin of whereWalker's query traversal). On a third traversal
// use-case, extract to packages/db instead of writing another one.
