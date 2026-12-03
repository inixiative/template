/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { BuilderNode } from '@inixiative/rules-builder';
import { isRangeShape } from '@template/ui/lib/rules/isRangeShape';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { relabelElementFields } from '@template/ui/lib/rules/relabelElementFields';

const SHOWN_LIST_LENGTH = 3;

export const conditionSummary = (
  leaf: BuilderNode,
  scope: RuleBuilderScope,
  fieldLabel?: string,
): string | null => {
  if (leaf.kind !== 'leaf') return null;
  if (leaf.leafKind === 'boolean') return leaf.literal?.value ? 'Always' : 'Never';
  if (!leaf.field) return null;
  const rawField = String(leaf.field.value ?? '');
  const [relabeled] = relabelElementFields(
    [
      {
        value: rawField,
        label: leaf.field.options.find((option) => option.value === rawField)?.label ?? rawField,
      },
    ],
    scope.decoration,
    scope.elementModel,
  );
  const label = fieldLabel ?? relabeled?.label ?? rawField;
  const operator = leaf.operator?.value;
  const operatorLabel = (operator && scope.operatorLabels?.[operator]) ?? operator ?? '';
  const current = leaf.value?.current;
  const valueLabel = (raw: unknown): string =>
    leaf.value?.options?.find((option) => String(option.value) === String(raw))?.label ??
    String(raw);
  const shownList = (values: unknown[]): string => {
    if (isRangeShape(leaf.value?.shape)) return values.map(valueLabel).join(' and ');
    if (values.length <= SHOWN_LIST_LENGTH) return values.map(valueLabel).join(', ');
    return `${values.slice(0, 2).map(valueLabel).join(', ')} +${values.length - 2} more`;
  };
  const shown = Array.isArray(current) ? shownList(current) : valueLabel(current ?? '');
  return `${label} ${operatorLabel} ${shown}`.trim();
};
