/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleAggregate } from '@template/ui/components/rules/RuleAggregate';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleWindow } from '@template/ui/components/rules/RuleWindow';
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
      node.depth > 0 && 'ml-4',
    )}
  >
    <div className="flex flex-wrap items-center gap-2">
      <RuleFieldSelect
        label="Field"
        value={node.field.value}
        options={node.field.options}
        scopes={node.scopes}
        onChange={node.field.set}
      />
      {node.arrayOperator && !node.arrayOperator.hidden ? (
        <Select
          aria-label="List operator"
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
          onChange={(event) =>
            node.count?.set(event.target.value === '' ? undefined : Number(event.target.value))
          }
        />
      ) : null}
      {node.aggregate ? <RuleAggregate aggregate={node.aggregate} /> : null}
      <RuleRemoveButton onClick={node.remove} />
    </div>
    {node.condition ? <RuleNode node={node.condition} /> : null}
    {node.filter && node.filter.children.length > 0 ? (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          Only counting items where
          {node.removeFilter ? (
            <Button type="button" variant="link" size="sm" onClick={node.removeFilter}>
              clear
            </Button>
          ) : null}
        </div>
        <RuleNode node={node.filter} />
        {node.window ? <RuleWindow window={node.window} /> : null}
      </div>
    ) : null}
    {node.filter && node.filter.children.length === 0 ? (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={node.filter.addRule}
      >
        + Filter items
      </Button>
    ) : null}
  </div>
);
