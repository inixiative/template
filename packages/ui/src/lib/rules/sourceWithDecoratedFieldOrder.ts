/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';
import { mapValues } from 'lodash-es';

const LAST_RANK = Number.MAX_SAFE_INTEGER;

export const sourceWithDecoratedFieldOrder = (
  source: RuleBuilderSource,
  decoration: Decoration | undefined,
): RuleBuilderSource => {
  if (!decoration?.labels?.fields || !source.maps) return source;
  const decorOf = (model: string, field: string) => fieldDecorOf(decoration, model, field);
  const rank = (model: string, field: string): number => {
    const decor = decorOf(model, field);
    if (decor?.hidden) return LAST_RANK;
    return decor?.order ?? LAST_RANK - 1;
  };
  const isOrdered = (model: string, names: string[]) =>
    names.some((name) => decorOf(model, name)?.hidden || decorOf(model, name)?.order != null);

  let hasChanged = false;
  const maps = mapValues(source.maps, (map) => {
    if (!map.models) return map;
    let hasModelChanged = false;
    const models = mapValues(map.models, (model, modelName) => {
      const modelFields = model.fields ?? {};
      const names = Object.keys(modelFields);
      if (!isOrdered(modelName, names)) return model;
      hasModelChanged = true;
      const sortedNames = names
        .map((name, index) => ({ name, index }))
        .sort((a, b) => rank(modelName, a.name) - rank(modelName, b.name) || a.index - b.index)
        .map(({ name }) => name);
      return {
        ...model,
        fields: Object.assign({}, ...sortedNames.map((name) => ({ [name]: modelFields[name] }))),
      };
    });
    if (!hasModelChanged) return map;
    hasChanged = true;
    return { ...map, models };
  });

  return hasChanged ? { ...source, maps } : source;
};
