/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { LeafCondition } from '@template/ui/lib/rules/LeafCondition';

export const clauseAdmitsAxisValue = (
  axisValue: string | undefined,
  clause: LeafCondition,
): boolean => {
  if (axisValue === undefined) return false;
  const values = Array.isArray(clause.value) ? clause.value : [];
  if (clause.operator === 'equals') return axisValue === clause.value;
  if (clause.operator === 'notEquals') return axisValue !== clause.value;
  if (clause.operator === 'in') return values.includes(axisValue);
  if (clause.operator === 'notIn') return !values.includes(axisValue);
  return true;
};
