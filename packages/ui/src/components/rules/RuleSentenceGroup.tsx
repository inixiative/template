/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { GroupNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleCombinatorSelect } from '@template/ui/components/rules/RuleCombinatorSelect';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';

export type RuleSentenceGroupProps = {
  node: GroupNode;
};

export const RuleSentenceGroup = ({ node }: RuleSentenceGroupProps) => (
  <div data-slot="rule-group" className="border-l-2 border-border py-0.5 pl-4">
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      Match
      <RuleCombinatorSelect operator={node.operator} />
      of these:
      <RuleRemoveButton onClick={node.remove} />
    </div>
    <div className="mt-2 flex flex-col gap-2">
      {node.children.map((child) => (
        <RuleNode key={child.id} node={child} />
      ))}
    </div>
    <Button type="button" variant="ghost" size="sm" className="mt-1.5" onClick={node.addRule}>
      <Icon icon="lucide:plus" className="mr-1 size-3.5" />
      Add condition
    </Button>
  </div>
);
