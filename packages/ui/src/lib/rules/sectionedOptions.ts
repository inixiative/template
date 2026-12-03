/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { NO_HIDDEN_AXES } from '@template/ui/lib/rules/noHiddenAxes';
import { optionsInAlphabeticalOrder } from '@template/ui/lib/rules/optionsInAlphabeticalOrder';
import { sectionLabel } from '@template/ui/lib/rules/sectionLabel';

export const sectionedOptions = <T extends { label: string; groups?: string[] }>(
  options: readonly T[],
  hidden: ReadonlySet<number> = NO_HIDDEN_AXES,
): (T & { group?: string })[] => {
  const grouped = options.map((option) => ({
    ...option,
    group: option.groups?.some((_, index) => !hidden.has(index))
      ? sectionLabel(option.groups, hidden)
      : undefined,
  }));
  const partitions = new Set(
    grouped.filter((option) => option.group).map((option) => JSON.stringify(option.groups)),
  );
  const hasUngrouped = grouped.some((option) => !option.group);
  const isOneSection = partitions.size === 0 || (partitions.size === 1 && !hasUngrouped);
  return optionsInAlphabeticalOrder(
    isOneSection ? grouped.map((option) => ({ ...option, group: undefined })) : grouped,
  );
};
