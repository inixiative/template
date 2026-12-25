/**
 * @atlas
 * @kind validator
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import {
  getLensRoot,
  type Lens,
  type LensNarrowing,
  type ModelNarrowing,
  projectLens,
  walkLensPath,
} from '@inixiative/json-rules';
import { omitForeignKeys } from '@template/db/lens';
import { isRowIdSource } from '@template/db/utils/ruleReferences';
import type { ResolvedRouteArgs } from '#/lib/routeTemplates/types';

const pathsPickedByNode = ({ picks = [], relations = {} }: ModelNarrowing): string[] => [
  ...picks,
  ...Object.entries(relations).flatMap(([relation, node]) =>
    pathsPickedByNode(node).map((path) => `${relation}.${path}`),
  ),
];

const pickedPaths = (lens: Lens | LensNarrowing): string[] =>
  'parent' in lens ? [...pickedPaths(lens.parent), ...pathsPickedByNode(lens.root ?? {})] : [];

/** Refuses, while the app boots, a list lens that picks a foreign key or shows a related row's id without a source. */
export const validateRouteFilterLens = ({ operationId, filterLens }: ResolvedRouteArgs): void => {
  if (!filterLens) return;

  const withoutForeignKeys = omitForeignKeys(filterLens);
  const foreignKey = pickedPaths(filterLens).find(
    (path) => walkLensPath(withoutForeignKeys, path).outcome === 'hidden',
  );
  if (foreignKey)
    throw new Error(
      `${operationId}: filterLens picks the foreign key '${foreignKey}'. Turn its relation on instead, with picks: ['id', 'name'] and sources: { id: { label: 'name' } }`,
    );

  const rootModel = getLensRoot(filterLens).model;
  for (const [path, { model, fields, sources }] of Object.entries(projectLens(filterLens))) {
    if (path === rootModel) continue;
    const id = Object.keys(fields).find(
      (field) => isRowIdSource(model, field) && !Object.hasOwn(sources, field),
    );
    if (id)
      throw new Error(
        `${operationId}: filterLens shows '${path}.${id}' without a source. Declare how people pick the row, sources: { ${id}: { label: 'name' } }, or leave ${id} out`,
      );
  }
};
