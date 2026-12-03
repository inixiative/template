/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { FacetGroups } from '@template/ui/lib/rules/FacetGroups';

export const EMPTY_FACET_GROUPS: FacetGroups = {
  containers: [],
  containerOf: new Map(),
  facetIds: new Set(),
};
