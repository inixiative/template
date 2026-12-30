/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueExpressionShape } from '@inixiative/json-rules';
import type { ValueShapeControl } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';

const VALUE_SHAPE_LABELS: Record<ValueExpressionShape, string> = {
  literal: 'Value',
  date: 'Date',
  source: 'Field',
  aggregate: 'Aggregate',
  if: 'If / then',
  list: 'List',
};

export type ValueShapeSelectProps = {
  shape: ValueShapeControl;
};

export const ValueShapeSelect = ({ shape }: ValueShapeSelectProps) => {
  const labeled = shape.options.map((option) => {
    const value = option.value as ValueExpressionShape;
    return { value, label: VALUE_SHAPE_LABELS[value] ?? option.label };
  });
  const options = labeled.some((option) => option.value === shape.value)
    ? labeled
    : [...labeled, { value: shape.value, label: VALUE_SHAPE_LABELS[shape.value] ?? shape.value }];

  return (
    <Select
      aria-label="Value shape"
      className="w-32"
      options={options}
      value={shape.value}
      onChange={shape.set}
    />
  );
};
