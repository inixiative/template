/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { FacetGroups } from '@template/ui/lib/rules/FacetGroups';

export const containersWithOptions = (
  groups: FacetGroups,
  options: readonly { value: string }[],
): FacetGroups['containers'] =>
  groups.containers.filter((container) =>
    options.some((option) => groups.containerOf.get(option.value) === container.id),
  );
