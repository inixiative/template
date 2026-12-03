/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { PickOption } from '@inixiative/rules-builder';

export const relabelOperators = (
  options: PickOption[],
  labels?: Record<string, string>,
): PickOption[] => {
  if (!labels) return options;
  return options.map((option) => ({ ...option, label: labels[option.value] ?? option.label }));
};
