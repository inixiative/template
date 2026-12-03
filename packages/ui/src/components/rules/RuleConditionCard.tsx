/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { LeafNode } from '@inixiative/rules-builder';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleCollapsedRow } from '@template/ui/components/rules/RuleCollapsedRow';
import { RuleFacetFieldPicker } from '@template/ui/components/rules/RuleFacetFieldPicker';
import { RuleOperatorValue } from '@template/ui/components/rules/RuleOperatorValue';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';
import { conditionSummary } from '@template/ui/lib/rules/conditionSummary';
import { isLeafComplete } from '@template/ui/lib/rules/isLeafComplete';
import { ruleRowClassName } from '@template/ui/lib/rules/ruleRowClassName';
import { useContext, useState } from 'react';

export type RuleConditionCardProps = {
  node: LeafNode;
};

export const RuleConditionCard = ({ node }: RuleConditionCardProps) => {
  const scope = useContext(RuleBuilderScopeContext);
  const { sentence, collapsible } = scope;
  const [isCollapsed, setIsCollapsed] = useState(
    () => Boolean(collapsible) && isLeafComplete(node),
  );
  const className = ruleRowClassName(sentence);

  if (collapsible && isCollapsed)
    return (
      <RuleCollapsedRow
        slot="rule-leaf"
        className={className}
        summary={conditionSummary(node, scope) ?? 'Condition'}
        onExpand={() => setIsCollapsed(false)}
        onRemove={node.remove}
      />
    );

  const renderControls = () => {
    if (node.leafKind === 'boolean' && node.literal) {
      const literal = node.literal;
      return (
        <RuleValueInput
          kind="Boolean"
          value={literal.value}
          onChange={(next) => literal.set(next === true)}
          className="w-44"
        />
      );
    }
    if (!node.field) return null;
    return (
      <>
        <RuleFacetFieldPicker
          selected={node.hoist?.id ?? node.field.value}
          options={node.field.options}
          set={node.field.set}
        />
        <RuleOperatorValue node={node} />
      </>
    );
  };

  return (
    <div data-slot="rule-leaf" className={className}>
      {collapsible ? (
        <button
          type="button"
          aria-label="Collapse"
          aria-expanded={true}
          onClick={() => setIsCollapsed(true)}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon icon="lucide:chevron-right" className="size-4 rotate-90" />
        </button>
      ) : null}
      {renderControls()}
      <RuleRemoveButton onClick={node.remove} />
    </div>
  );
};
