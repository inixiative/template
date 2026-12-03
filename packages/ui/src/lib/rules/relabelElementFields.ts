/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration, PickOption } from '@inixiative/rules-builder';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';

export const relabelElementFields = (
  options: readonly PickOption[],
  decoration: Decoration | undefined,
  model: string | undefined,
): readonly (PickOption & { hidden?: boolean })[] => {
  if (!model || !decoration?.labels?.fields) return options;
  return options.map((option) => {
    const decor = fieldDecorOf(decoration, model, option.value);
    return { ...option, label: decor?.label ?? option.label, hidden: decor?.hidden };
  });
};
