/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleAggregate } from '@template/ui/components/rules/condition/RuleAggregate';
import { RuleArrayBody } from '@template/ui/components/rules/condition/RuleArrayBody';
import { RemoveButton } from '@template/ui/components/rules/shared/RemoveButton';
import { RuleFieldSelect } from '@template/ui/components/rules/shared/RuleFieldSelect';
import { numberFromInput } from '@template/ui/lib/numberFromInput';
import { cn } from '@template/ui/lib/utils';

export type RuleArrayProps = {
  node: ArrayNode;
};

export const RuleArray = ({ node }: RuleArrayProps) => (
  <div
    data-slot="rule-array"
    aria-invalid={!node.valid}
    className={cn(
      'flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-primary bg-muted/20 p-2.5',
      'aria-[invalid=true]:border-destructive/60',
      node.depth > 0 && 'ml-4',
    )}
  >
    <div className="flex flex-wrap items-center gap-2">
      {node.hoist ? (
        <span className="text-sm font-medium">{node.hoist.label}</span>
      ) : (
        <RuleFieldSelect
          label="Array field"
          value={node.field.value}
          options={node.field.options}
          scopes={node.scopes}
          onChange={node.field.set}
        />
      )}
      {node.arrayOperator && !node.arrayOperator.hidden ? (
        <Select
          aria-label="Array operator"
          className="w-36"
          options={node.arrayOperator.options}
          value={node.arrayOperator.value ?? ''}
          onChange={node.arrayOperator.set}
        />
      ) : null}
      {node.count ? (
        <Input
          aria-label="Count"
          type="number"
          min={0}
          className="w-20"
          value={node.count.value ?? ''}
          onChange={(event) => node.count?.set(numberFromInput(event.currentTarget))}
        />
      ) : null}
      {node.aggregate ? <RuleAggregate aggregate={node.aggregate} /> : null}
      <RemoveButton label="Remove array rule" onClick={node.remove} />
    </div>
    <RuleArrayBody node={node} />
  </div>
);
