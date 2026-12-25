/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { type Decoration, modelDecor, type RuleBuilderSource } from '@inixiative/rules-builder';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { lowerCase, toMerged, upperFirst } from 'es-toolkit';

/** A decoration in which every model and field it leaves unnamed is called by its own name in words: `customerModel` is "Customer model". */
export const withReadableLabels = (
  { maps }: RuleBuilderSource,
  decoration: Decoration = { facets: [] },
): Decoration => {
  const { labels } = decoration;
  const keys = Object.entries(maps).flatMap(([mapName, { models }]) =>
    Object.entries(models).flatMap(([model, { fields }]) => [
      model,
      ...Object.entries(fields)
        // why: a field's label wins over its model's, so a relation to a named model keeps that name
        .filter(([, { type }]) => !modelDecor(labels, mapName, type).label)
        .map(([field]) => `${model}.${field}`),
    ]),
  );
  const names = recordFromKeys(keys, (key) => ({
    label: upperFirst(lowerCase(key.slice(key.indexOf('.') + 1))),
  }));
  return { ...decoration, labels: { ...labels, models: toMerged(names, labels?.models ?? {}) } };
};
