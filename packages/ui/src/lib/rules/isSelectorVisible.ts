/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type {
  ArrayNode,
  Decoration,
  RuleBuilderSource,
  SourceValues,
} from '@inixiative/rules-builder';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { selectorClause } from '@template/ui/lib/rules/selectorClause';
import { selectorItems } from '@template/ui/lib/rules/selectorItems';

export const isSelectorVisible = (
  node: ArrayNode,
  selector: SelectorSpec,
  sourceValues: SourceValues[] | undefined,
  source: RuleBuilderSource | undefined,
  decoration: Decoration | undefined,
): boolean =>
  selectorItems(sourceValues, source, node, selector, decoration).length > 0 ||
  Boolean(selectorClause(node, selector));
