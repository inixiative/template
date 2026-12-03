/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderSource } from '@inixiative/rules-builder';

export const relationModelName = (
  source: RuleBuilderSource | undefined,
  relation: string,
): string | undefined => {
  const models = source?.maps?.[source.mapName]?.models;
  if (!models || !source) return undefined;
  let model: string = source.model;
  for (const segment of relation.split('.')) {
    const field = models[model]?.fields?.[segment];
    const type = field && typeof field === 'object' && 'type' in field ? field.type : undefined;
    if (typeof type !== 'string') return undefined;
    model = type;
  }
  return model;
};
