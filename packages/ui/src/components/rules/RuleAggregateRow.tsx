/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { AggregateControl, ArrayNode } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleDateWindowControl } from '@template/ui/components/rules/RuleDateWindowControl';
import { RulePresetChip } from '@template/ui/components/rules/RulePresetChip';
import { RuleRangeValue } from '@template/ui/components/rules/RuleRangeValue';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';
import { dateWindowLeafOf } from '@template/ui/lib/rules/dateWindowLeafOf';
import { fieldDecorOf } from '@template/ui/lib/rules/fieldDecorOf';
import { isRangeShape } from '@template/ui/lib/rules/isRangeShape';
import { relabelOperators } from '@template/ui/lib/rules/relabelOperators';
import { relationModelName } from '@template/ui/lib/rules/relationModelName';
import { ruleRowClassName } from '@template/ui/lib/rules/ruleRowClassName';
import { startTransition, useContext } from 'react';

export type RuleAggregateRowProps = {
  node: ArrayNode;
  aggregate: AggregateControl;
};

export const RuleAggregateRow = ({ node, aggregate }: RuleAggregateRowProps) => {
  const { sentence, operatorLabels, decoration, source } = useContext(RuleBuilderScopeContext);
  const model = relationModelName(source, node.field.value ?? '');
  const aggregateField = aggregate.field.value;
  const aggregateFieldLabel =
    (model && aggregateField
      ? fieldDecorOf(decoration, model, aggregateField)?.label
      : undefined) ??
    aggregate.field.options.find((option) => option.value === aggregateField)?.label ??
    aggregateField ??
    '';
  const current = aggregate.value.current;

  const renderThreshold = () => {
    if (aggregate.value.shape === 'none') return null;
    if (isRangeShape(aggregate.value.shape))
      return <RuleRangeValue value={aggregate.value} kind="Int" isDashedWhenEmpty />;
    return (
      <RuleValueInput
        kind="Float"
        aria-label="Threshold"
        value={typeof current === 'number' ? current : null}
        onChange={(next) => aggregate.value.set(next)}
        placeholder="amount"
        isEmpty={typeof current !== 'number'}
        className="w-28"
      />
    );
  };

  return (
    <div data-slot="rule-preset" className={ruleRowClassName(sentence)}>
      <RulePresetChip label={`Total ${aggregateFieldLabel}`} />
      <Select
        aria-label="Operator"
        options={relabelOperators(aggregate.operator.options, operatorLabels)}
        value={aggregate.operator.value ?? ''}
        onChange={(next) => startTransition(() => aggregate.operator.set(next))}
        placeholder="operator"
        className="h-9 w-40"
      />
      {renderThreshold()}
      <span className="text-xs text-muted-foreground">{aggregateFieldLabel}</span>
      <RuleDateWindowControl node={node} leaf={dateWindowLeafOf(node.condition)} />
      <RuleRemoveButton onClick={node.remove} />
    </div>
  );
};
