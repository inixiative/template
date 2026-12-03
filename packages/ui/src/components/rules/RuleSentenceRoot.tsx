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

export type RuleSentence = { before: string; after: string; showLeadInWhenEmpty?: boolean };

export type RuleSentenceRootProps = {
  root: GroupNode;
  sentence: RuleSentence;
};

export const RuleSentenceRoot = ({ root, sentence }: RuleSentenceRootProps) => {
  const hasRows = root.children.length > 0;
  const isAny = root.operator.value === 'any';
  return (
    <div data-slot="rule-sentence-root" className="flex flex-col gap-3">
      {hasRows || (sentence.showLeadInWhenEmpty ?? true) ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {sentence.before}
          <RuleCombinatorSelect operator={root.operator} />
          {sentence.after}
        </div>
      ) : null}
      {hasRows ? (
        <div className="flex flex-col gap-3">
          {root.children.map((child) => (
            <RuleNode key={child.id} node={child} />
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={root.addRule}
          tooltip="Adds one more condition to this rule"
          className="h-12 flex-1 gap-2 border-2 border-dashed bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        >
          <Icon icon="lucide:plus" className="size-4" />
          {hasRows ? 'Add another condition' : 'Add a condition'}
        </Button>
        <Button
          show={root.canAddGroup}
          type="button"
          variant="ghost"
          className="h-12"
          onClick={root.addGroup}
          tooltip={
            isAny
              ? 'For mixed logic like "A or (B and C)": starts a nested group where every condition must match'
              : 'For mixed logic like "A and (B or C)": starts a nested group; set it to "any" so matching one of its conditions is enough'
          }
        >
          {isAny ? 'Add "and" group' : 'Add "either/or" group'}
        </Button>
      </div>
    </div>
  );
};
