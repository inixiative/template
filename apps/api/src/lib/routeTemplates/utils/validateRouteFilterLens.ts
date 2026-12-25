/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import { fieldOf } from '@inixiative/field-map';
import {
  assertValidNarrowing,
  getLensRoot,
  type Lens,
  type LensNarrowing,
  type ModelNarrowing,
  projectLens,
} from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { foreignKeyColumns } from '@template/db/lens';
import { isRowIdSource } from '@template/db/utils/ruleReferences';
import { intersection } from 'es-toolkit';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

const foreignKeysPickedByNode = (
  model: string,
  { picks = [], relations = {} }: ModelNarrowing,
): string[] => [
  ...intersection(picks, foreignKeyColumns(model)).map((column) => `${model}.${column}`),
  ...Object.entries(relations).flatMap(([relation, node]) => {
    const related = fieldOf(prismaMap, model, relation);
    return related ? foreignKeysPickedByNode(related.type, node) : [];
  }),
];

const pickedForeignKeys = (lens: Lens | LensNarrowing): string[] => {
  if (!('parent' in lens)) return [];
  return [
    ...foreignKeysPickedByNode(getLensRoot(lens).model, lens.root ?? {}),
    ...Object.entries(lens.mapDefaults?.prisma?.models ?? {}).flatMap(([model, node]) =>
      foreignKeysPickedByNode(model, node),
    ),
    ...pickedForeignKeys(lens.parent),
  ];
};

/** Refuses, while the app boots, a list lens that is invalid, picks a foreign key, or shows a related row's id without a source. */
export const validateRouteFilterLens = ({ operationId, filterLens }: ResolvedRouteArgs): void => {
  if (!filterLens) return;
  assertValidNarrowing(filterLens);

  const [foreignKey] = pickedForeignKeys(filterLens);
  if (foreignKey)
    throw new Error(
      `${operationId}: filterLens picks the foreign key ${foreignKey}. Turn on the relation it points through instead, with picks: ['id', 'name'] and sources: { id: { label: 'name' } }`,
    );

  const rootModel = getLensRoot(filterLens).model;
  for (const [path, { model, fields, sources }] of Object.entries(projectLens(filterLens))) {
    if (path === rootModel) continue;
    const id = Object.keys(fields).find(
      (field) => isRowIdSource(model, field) && !Object.hasOwn(sources, field),
    );
    if (id)
      throw new Error(
        `${operationId}: filterLens shows ${path}.${id} without a source. Declare how people pick the row, sources: { ${id}: { label: 'name' } }, or { ${id}: true } when it has no name, or leave ${id} out`,
      );
  }
};
