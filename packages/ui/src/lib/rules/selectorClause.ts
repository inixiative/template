/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode, LeafNode } from '@inixiative/rules-builder';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';

const isSelectorLeaf =
  (selector: SelectorSpec) =>
  (
    clause: ArrayNode['selectorClauses'] extends (infer T)[] | undefined ? T : never,
  ): clause is LeafNode =>
    clause.kind === 'leaf' && clause.field?.value === selector.field;

export const selectorClause = (node: ArrayNode, selector: SelectorSpec): LeafNode | undefined =>
  (node.selectorClauses ?? []).find(isSelectorLeaf(selector)) ??
  (node.condition?.children ?? []).find(isSelectorLeaf(selector));
