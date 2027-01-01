/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { AggregateControl } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleValueInput } from '@template/ui/components/rules/condition/RuleValueInput';
import { RuleFieldSelect } from '@template/ui/components/rules/shared/RuleFieldSelect';

export type RuleAggregateProps = {
  aggregate: AggregateControl;
};

export const RuleAggregate = ({ aggregate }: RuleAggregateProps) => (
  <>
    <Select
      aria-label="Aggregate mode"
      className="w-28"
      options={aggregate.modeOptions}
      value={aggregate.mode}
      onChange={aggregate.setMode}
    />
    <RuleFieldSelect
      label="Aggregate field"
      value={aggregate.field.value}
      options={aggregate.field.options}
      onChange={aggregate.field.set}
    />
    <Select
      aria-label="Aggregate operator"
      className="w-48"
      placeholder="Pick an operator"
      options={aggregate.operator.options}
      value={aggregate.operator.value ?? ''}
      onChange={aggregate.operator.set}
    />
    <RuleValueInput value={aggregate.value} label="Aggregate value" />
  </>
);
