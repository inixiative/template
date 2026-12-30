/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import {
  assertValidNarrowing,
  getLensRoot,
  type Lens,
  type LensNarrowing,
  type ModelNarrowing,
  projectLens,
} from '@inixiative/json-rules';
import { type ModelName, relationsOfModel, toModelName } from '@template/db';
import { foreignKeyColumns } from '@template/db/lens';
import { isRowIdSource } from '@template/db/utils/ruleReferences';
import { intersection } from 'es-toolkit';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

const foreignKeysPickedByNode = (
  model: ModelName,
  { picks = [], relations = {} }: ModelNarrowing,
): string[] => [
  ...intersection(picks, foreignKeyColumns(model)).map((column) => `${model}.${column}`),
  ...relationsOfModel(model).flatMap(({ field, targetModel }) =>
    relations[field] ? foreignKeysPickedByNode(targetModel, relations[field]) : [],
  ),
];

const pickedForeignKeys = (lens: Lens | LensNarrowing): string[] => {
  if (!('parent' in lens)) return [];
  return [
    ...foreignKeysPickedByNode(toModelName(getLensRoot(lens).model), lens.root ?? {}),
    ...Object.entries(lens.mapDefaults?.prisma?.models ?? {}).flatMap(([model, node]) =>
      foreignKeysPickedByNode(toModelName(model), node),
    ),
    ...pickedForeignKeys(lens.parent),
  ];
};

/** Refuses, while the app boots, a list lens that is invalid, picks a foreign key, or shows a related row's id without a source. */
export const validateRouteFilterLens = ({
  operationId,
  filterLens,
  sourcesLens,
}: ResolvedRouteArgs): void => {
  if (sourcesLens) assertValidNarrowing(sourcesLens);
  if (!filterLens) return;
  assertValidNarrowing(filterLens);

  const [foreignKey] = pickedForeignKeys(filterLens);
  if (foreignKey)
    throw new Error(
      `${operationId}: filterLens picks the foreign key ${foreignKey}. Turn on the relation it points through instead, with labelledId()`,
    );

  const rootModel = getLensRoot(filterLens).model;
  for (const [path, { model, fields, sources }] of Object.entries(projectLens(filterLens))) {
    if (path === rootModel) continue;
    const id = Object.keys(fields).find(
      (field) => isRowIdSource(model, field) && !Object.hasOwn(sources, field),
    );
    if (id)
      throw new Error(
        `${operationId}: filterLens shows ${path}.${id} without a source. Declare how people pick the row, with labelledId('<label column>'), or sources: { ${id}: true } when nothing names it, or leave ${id} out`,
      );
  }
};
