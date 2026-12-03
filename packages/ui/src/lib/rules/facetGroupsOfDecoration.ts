/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { type Decoration, facetId } from '@inixiative/rules-builder';
import { EMPTY_FACET_GROUPS } from '@template/ui/lib/rules/emptyFacetGroups';
import type { FacetGroups } from '@template/ui/lib/rules/FacetGroups';

export const facetGroupsOfDecoration = (
  decoration: Decoration | undefined,
  rootLabel?: string,
): FacetGroups => {
  const facets = decoration?.facets ?? [];
  if (!facets.length) return EMPTY_FACET_GROUPS;

  const containers: FacetGroups['containers'] = [];
  const containerOf = new Map<string, string>();
  const facetIds = new Set<string>();
  const sharedContainerIds = new Map<string, string>();
  for (const facet of facets) {
    const id = facetId(facet);
    facetIds.add(id);
    const home = (facet as { container?: string }).container;
    if (home === 'root' || (facet.label && facet.label === rootLabel)) {
      containerOf.set(id, '');
      continue;
    }
    if (!home) {
      containers.push({ id, label: facet.label ?? id, icon: facet.icon });
      containerOf.set(id, id);
      continue;
    }
    const sharedId = sharedContainerIds.get(home);
    if (sharedId) {
      containerOf.set(id, sharedId);
      continue;
    }
    sharedContainerIds.set(home, id);
    containers.push({ id, label: home, icon: facet.icon });
    containerOf.set(id, id);
  }

  return { containers, containerOf, facetIds };
};
