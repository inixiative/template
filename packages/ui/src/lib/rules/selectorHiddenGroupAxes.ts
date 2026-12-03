/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { dedicatedSourceValues } from '@template/ui/lib/rules/dedicatedSourceValues';
import { hiddenGroupAxes } from '@template/ui/lib/rules/hiddenGroupAxes';
import { NO_HIDDEN_AXES } from '@template/ui/lib/rules/noHiddenAxes';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { sourceValuesGroupAxes } from '@template/ui/lib/rules/sourceValuesGroupAxes';

export const selectorHiddenGroupAxes = (
  scope: Pick<RuleBuilderScope, 'source' | 'decoration' | 'sourceValues'>,
  node: ArrayNode,
  selector: SelectorSpec,
): ReadonlySet<number> => {
  const entry = dedicatedSourceValues(scope.sourceValues, node.field.value, selector.field);
  if (!entry) return NO_HIDDEN_AXES;
  return hiddenGroupAxes(scope, entry.model, sourceValuesGroupAxes(scope.source, entry));
};
