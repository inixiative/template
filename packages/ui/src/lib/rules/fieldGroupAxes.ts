/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderSource } from '@inixiative/rules-builder';

export const fieldGroupAxes = (
  source: RuleBuilderSource | undefined,
  mapName: string,
  model: string,
  field: string,
): readonly string[] | undefined => {
  const entry = source?.maps?.[mapName]?.models?.[model]?.fields?.[field];
  return entry && typeof entry === 'object' && 'groupBy' in entry
    ? (entry.groupBy as readonly string[] | undefined)
    : undefined;
};
