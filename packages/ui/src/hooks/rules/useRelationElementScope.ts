/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { EMPTY_FACET_GROUPS } from '@template/ui/lib/rules/emptyFacetGroups';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { useContext, useMemo } from 'react';

export const useRelationElementScope = (node: ArrayNode): RuleBuilderScope => {
  const parent = useContext(RuleBuilderScopeContext);
  const elementModel = node.relation?.modelName;
  return useMemo(
    () => ({
      ...parent,
      groups: EMPTY_FACET_GROUPS,
      rootLabel: '',
      rootIcon: undefined,
      elementModel,
    }),
    [parent, elementModel],
  );
};
