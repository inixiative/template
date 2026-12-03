/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { RuleAggregateRow } from '@template/ui/components/rules/RuleAggregateRow';
import { RuleFacetRow } from '@template/ui/components/rules/RuleFacetRow';
import { RuleGroupBox } from '@template/ui/components/rules/RuleGroupBox';
import { RulePresetRow } from '@template/ui/components/rules/RulePresetRow';
import { RuleRelationScope } from '@template/ui/components/rules/RuleRelationScope';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { useRelationElementScope } from '@template/ui/hooks/rules/useRelationElementScope';
import { cn } from '@template/ui/lib/utils';

export type RuleArrayRowProps = {
  node: ArrayNode;
};

export const RuleArrayRow = ({ node }: RuleArrayRowProps) => {
  const elementScope = useRelationElementScope(node);
  if (node.atomic) return <RulePresetRow node={node} />;
  if (node.aggregate) return <RuleAggregateRow node={node} aggregate={node.aggregate} />;
  if (node.hoist) return <RuleFacetRow node={node} />;
  const predicate = node.condition;
  if (!predicate)
    return (
      <div
        data-slot="rule-array"
        className={cn(
          'overflow-hidden rounded-lg border border-l-2 border-border border-l-primary bg-muted/20',
          node.depth > 0 && 'ml-3.5',
        )}
      >
        <div className="flex flex-wrap items-center gap-2 bg-primary/10 px-2.5 py-2">
          <RuleRelationScope node={node} />
          <div className="ml-auto">
            <RuleRemoveButton onClick={node.remove} />
          </div>
        </div>
      </div>
    );
  return (
    <RuleGroupBox
      operator={predicate.operator}
      nodes={predicate.children}
      addRule={predicate.addRule}
      addGroup={predicate.addGroup}
      canAddGroup={predicate.canAddGroup}
      remove={node.remove}
      isNested={node.depth > 0}
      relation={<RuleRelationScope node={node} />}
      childScope={elementScope}
    />
  );
};
