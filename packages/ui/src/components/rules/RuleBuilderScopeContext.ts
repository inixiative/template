/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { EMPTY_FACET_GROUPS } from '@template/ui/lib/rules/emptyFacetGroups';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { createContext } from 'react';

export const RuleBuilderScopeContext = createContext<RuleBuilderScope>({
  groups: EMPTY_FACET_GROUPS,
  rootLabel: '',
});
