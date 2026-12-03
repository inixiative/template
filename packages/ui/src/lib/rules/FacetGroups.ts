/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses none
 */
export type FacetGroups = {
  containers: { id: string; label: string; icon?: string }[];
  containerOf: Map<string, string>;
  facetIds: Set<string>;
};
