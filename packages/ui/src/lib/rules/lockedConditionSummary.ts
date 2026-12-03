/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { decoratedFieldLabel } from '@template/ui/lib/rules/decoratedFieldLabel';
import { dedicatedSourceValues } from '@template/ui/lib/rules/dedicatedSourceValues';
import { elementFieldOwner } from '@template/ui/lib/rules/elementFieldOwner';
import type { LeafCondition } from '@template/ui/lib/rules/LeafCondition';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { selectorOptionsOfSourceValues } from '@template/ui/lib/rules/selectorOptionsOfSourceValues';

export const lockedConditionSummary = (
  clause: LeafCondition,
  scope: RuleBuilderScope,
  relation?: string,
): string => {
  const rawField = String(clause.field ?? '');
  const label =
    decoratedFieldLabel(scope, rawField) ??
    elementFieldOwner(scope.source, scope.elementModel, rawField)?.field ??
    rawField;
  const operator = clause.operator ?? 'equals';
  const operatorLabel = scope.operatorLabels?.[operator] ?? operator;
  const dedicated = dedicatedSourceValues(scope.sourceValues, relation, rawField);
  const valueLabels = new Map(
    selectorOptionsOfSourceValues(dedicated?.options).map((option) => [option.value, option.label]),
  );
  const shownValue = (each: unknown) => valueLabels.get(String(each)) ?? String(each ?? '');
  const shown = Array.isArray(clause.value)
    ? clause.value.map(shownValue).join(', ')
    : shownValue(clause.value);
  return `${label} ${operatorLabel} ${shown}`.trim();
};
