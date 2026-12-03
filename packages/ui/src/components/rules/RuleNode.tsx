/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { BuilderNode } from '@inixiative/rules-builder';
import { RuleArrayRow } from '@template/ui/components/rules/RuleArrayRow';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleConditionCard } from '@template/ui/components/rules/RuleConditionCard';
import { RuleGroupBox } from '@template/ui/components/rules/RuleGroupBox';
import { RuleIfRow } from '@template/ui/components/rules/RuleIfRow';
import { RulePresetChip } from '@template/ui/components/rules/RulePresetChip';
import { RulePresetRow } from '@template/ui/components/rules/RulePresetRow';
import { RuleSentenceGroup } from '@template/ui/components/rules/RuleSentenceGroup';
import { useContext } from 'react';

export type RuleNodeProps = {
  node: BuilderNode;
};

export const RuleNode = ({ node }: RuleNodeProps) => {
  const { sentence } = useContext(RuleBuilderScopeContext);
  if (node.kind === 'if')
    return <RuleIfRow node={node} renderNode={(child) => <RuleNode node={child} />} />;
  if (node.kind !== 'array' && node.atomic) return <RulePresetRow node={node} />;
  if (node.kind === 'array') return <RuleArrayRow node={node} />;
  if (node.kind === 'leaf') return <RuleConditionCard node={node} />;
  if (sentence && !node.hoist) return <RuleSentenceGroup node={node} />;
  return (
    <RuleGroupBox
      operator={node.operator}
      nodes={node.children}
      addRule={node.addRule}
      addGroup={node.addGroup}
      canAddGroup={node.canAddGroup}
      remove={node.remove}
      isNested={node.depth > 0}
      relation={
        node.hoist ? <RulePresetChip icon={node.hoist.icon} label={node.hoist.label} /> : undefined
      }
    />
  );
};
