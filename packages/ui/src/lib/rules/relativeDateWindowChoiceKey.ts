/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { RELATIVE_DATE_WINDOW_CHOICES } from '@template/ui/lib/rules/relativeDateWindowChoices';
import { isEqual } from 'lodash-es';

export const relativeDateWindowChoiceKey = (current: unknown, emptyKey: string): string => {
  if (current == null) return emptyKey;
  const choice = RELATIVE_DATE_WINDOW_CHOICES.find(
    (entry) => entry.expression && isEqual(entry.expression, current),
  );
  return choice?.key ?? 'custom';
};
