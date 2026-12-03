/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleFacetFieldPicker } from '@template/ui/components/rules/RuleFacetFieldPicker';
import { relabelOperators } from '@template/ui/lib/rules/relabelOperators';
import { startTransition, useContext } from 'react';

export type RuleRelationScopeProps = {
  node: ArrayNode;
};

export const RuleRelationScope = ({ node }: RuleRelationScopeProps) => {
  const { operatorLabels } = useContext(RuleBuilderScopeContext);
  const arrayOperator = node.arrayOperator;
  const count = node.count;
  return (
    <>
      <RuleFacetFieldPicker
        selected={node.field.value}
        options={node.field.options}
        set={node.field.set}
      />
      {arrayOperator ? (
        <Select
          aria-label="Match"
          options={relabelOperators(arrayOperator.options, operatorLabels)}
          value={arrayOperator.value ?? ''}
          onChange={(next) => startTransition(() => arrayOperator.set(next))}
          placeholder="match"
          className="h-9 w-32"
        />
      ) : null}
      {count ? (
        <Input
          aria-label="Count"
          className="h-9 w-16"
          type="number"
          value={count.value ?? ''}
          onChange={(event) => {
            const next = Number(event.target.value);
            count.set(event.target.value === '' || !Number.isFinite(next) ? undefined : next);
          }}
        />
      ) : null}
    </>
  );
};
