/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueAggregateMode } from '@inixiative/json-rules';
import { AGGREGATE_MODE_LABELS, type AggregateValueNode } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleArrayClauses } from '@template/ui/components/rules/RuleArrayClauses';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';

export type ValueAggregateProps = {
  node: AggregateValueNode;
};

export const ValueAggregateHeader = ({ node }: ValueAggregateProps) => {
  const modeOptions = node.mode.options.map((option) => {
    const value = option.value as ValueAggregateMode;
    const label =
      value in AGGREGATE_MODE_LABELS
        ? AGGREGATE_MODE_LABELS[value as keyof typeof AGGREGATE_MODE_LABELS]
        : option.label;
    return { value, label };
  });

  return (
    <>
      <Select
        aria-label="Aggregate mode"
        className="w-28"
        options={modeOptions}
        value={node.mode.value}
        onChange={node.mode.set}
      />
      {node.field ? (
        <Select
          aria-label="Aggregate field"
          className="w-44"
          options={[{ value: '', label: 'All rows' }, ...node.field.options]}
          value={node.field.value ?? ''}
          onChange={(next) => node.field?.set(next || undefined)}
        />
      ) : null}
      <span className="text-sm text-muted-foreground">of</span>
      <RuleFieldSelect
        label="Array field"
        value={node.list.field.value}
        options={node.list.field.options}
        scopes={node.list.scopes}
        onChange={node.list.field.set}
      />
    </>
  );
};

export const ValueAggregateBody = ({ node }: ValueAggregateProps) => (
  <RuleArrayClauses node={node.list} />
);
