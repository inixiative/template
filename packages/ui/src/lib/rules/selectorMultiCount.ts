/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode, GroupNode } from '@inixiative/rules-builder';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { selectorClause } from '@template/ui/lib/rules/selectorClause';

export const selectorMultiCount = (node: ArrayNode, selector: SelectorSpec): number | undefined => {
  const block = (node.selectorClauses ?? []).find(
    (clause): clause is GroupNode =>
      clause.kind === 'group' &&
      clause.children.some(
        (child) => child.kind === 'leaf' && child.field?.value === selector.field,
      ),
  );
  if (block) return block.children.length;
  const current = selectorClause(node, selector)?.value?.current;
  return Array.isArray(current) ? current.length : undefined;
};
