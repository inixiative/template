/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration, PickOption, RuleBuilderSource } from '@inixiative/rules-builder';
import { elementFieldOwner } from '@template/ui/lib/rules/elementFieldOwner';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';

export const flagHiddenAnchorFields = (
  options: readonly PickOption[],
  decoration: Decoration | undefined,
  source: RuleBuilderSource | undefined,
  facetIds: ReadonlySet<string>,
): readonly (PickOption & { hidden?: boolean })[] => {
  if (!decoration?.labels?.fields || !source) return options;
  return options.map((option) => {
    if (facetIds.has(option.value)) return option;
    const owner = elementFieldOwner(source, source.model, option.value);
    const decor = owner && fieldDecorOf(decoration, owner.model, owner.field);
    return decor?.hidden ? { ...option, hidden: true } : option;
  });
};
