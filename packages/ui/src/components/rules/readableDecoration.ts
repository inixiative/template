/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { lowerCase, upperFirst } from 'es-toolkit';

/** A decoration in which every field it leaves unnamed is called by its own name in words: `customerModel` is "Customer model". */
export const readableDecoration = (
  { maps }: RuleBuilderSource,
  decoration: Decoration = { facets: [] },
): Decoration => {
  const authored = decoration.labels?.models ?? {};
  const unnamed = Object.entries(maps).flatMap(([mapName, { models }]) =>
    Object.entries(models).flatMap(([model, { fields }]) =>
      Object.entries(fields)
        // why: a field's label wins over its model's, so a relation to a named model keeps that name
        .filter(([, { type }]) => !(type in authored || `${mapName}:${type}` in authored))
        .map(([field]) => `${model}.${field}`),
    ),
  );
  const derived = recordFromKeys(unnamed, (key) => ({
    label: upperFirst(lowerCase(key.slice(key.indexOf('.') + 1))),
  }));
  return {
    ...decoration,
    labels: { ...decoration.labels, models: { ...derived, ...authored } },
  };
};
