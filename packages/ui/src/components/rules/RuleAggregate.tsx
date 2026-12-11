/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { AGGREGATE_MODES } from '@inixiative/json-rules';
import type { AggregateControl } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';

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
      onChange={(mode) => {
        const next = AGGREGATE_MODES.find((known) => known === mode);
        if (next) aggregate.setMode(next);
      }}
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
