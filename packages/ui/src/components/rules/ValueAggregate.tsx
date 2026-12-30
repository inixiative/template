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
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';
import { cn } from '@template/ui/lib/utils';

const MODE_LABELS: Partial<Record<ValueAggregateMode, string>> = AGGREGATE_MODE_LABELS;

export type ValueAggregateProps = {
  node: AggregateValueNode;
};

export const ValueAggregate = ({ node }: ValueAggregateProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;
  const modeOptions = node.mode.options.map((option) => {
    const value = option.value as ValueAggregateMode;
    return { value, label: MODE_LABELS[value] ?? option.label };
  });

  return (
    <div
      data-slot="value-aggregate"
      aria-invalid={invalid}
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-primary bg-muted/20 p-2.5',
        'aria-[invalid=true]:border-destructive/60',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        <Select
          aria-label="Aggregate mode"
          className="w-28"
          options={modeOptions}
          value={node.mode.value}
          onChange={node.mode.set}
        />
        {node.field ? (
          <Select
            aria-label="Aggregate column"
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
        {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
      </div>
      <RuleArrayClauses node={node.list} />
      <ValueIssues issues={node.issues} />
    </div>
  );
};
