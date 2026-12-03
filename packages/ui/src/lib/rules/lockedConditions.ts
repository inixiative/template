/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import {
  type ArrayNode,
  type Decoration,
  facetId,
  whereConditions,
} from '@inixiative/rules-builder';
import type { LeafCondition } from '@template/ui/lib/rules/LeafCondition';

export const lockedConditions = (
  node: ArrayNode,
  decoration: Decoration | undefined,
): LeafCondition[] => {
  const hoistId = node.hoist?.id;
  if (!hoistId || !decoration) return [];
  const facet = decoration.facets.find((entry) => facetId(entry) === hoistId);
  return whereConditions(facet?.where).flatMap((clause) => {
    const leaf = clause as LeafCondition;
    return leaf.field ? [{ field: leaf.field, operator: leaf.operator, value: leaf.value }] : [];
  });
};
