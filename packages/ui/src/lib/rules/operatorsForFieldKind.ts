/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { PickOption } from '@inixiative/rules-builder';

// why: a picked day never equals a full timestamp, so DateTime fields offer the day-precision operators only
const DAY_PRECISION_OPERATORS = new Set([
  'before',
  'notBefore',
  'after',
  'notAfter',
  'onOrBefore',
  'onOrAfter',
  'within',
  'notWithin',
  'between',
  'notBetween',
  'isEmpty',
  'notEmpty',
]);

export const operatorsForFieldKind = (
  options: PickOption[],
  kind: string | undefined,
  current?: string,
): PickOption[] => {
  if (kind !== 'DateTime') return options;
  const seen = new Set<string>();
  return options.filter((option) => {
    if (seen.has(option.value)) return false;
    if (!DAY_PRECISION_OPERATORS.has(option.value) && option.value !== current) return false;
    seen.add(option.value);
    return true;
  });
};
