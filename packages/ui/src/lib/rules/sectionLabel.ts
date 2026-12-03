/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { NO_HIDDEN_AXES } from '@template/ui/lib/rules/noHiddenAxes';

const SECTION_LABEL_MAX_LENGTH = 140;

export const sectionLabel = (
  groups: readonly string[],
  hidden: ReadonlySet<number> = NO_HIDDEN_AXES,
): string => {
  const label = groups.filter((_, index) => !hidden.has(index)).join(' › ');
  if (label.length <= SECTION_LABEL_MAX_LENGTH) return label;
  return `${label.slice(0, SECTION_LABEL_MAX_LENGTH - 1)}…`;
};
