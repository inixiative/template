/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { BuilderNode, GroupNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleMatchToggle } from '@template/ui/components/rules/RuleMatchToggle';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { cn } from '@template/ui/lib/utils';
import type { ReactNode } from 'react';

export type RuleGroupBoxProps = {
  operator: GroupNode['operator'];
  nodes: BuilderNode[];
  addRule: () => void;
  addGroup: () => void;
  canAddGroup: boolean;
  remove?: () => void;
  isNested: boolean;
  relation?: ReactNode;
  childScope?: RuleBuilderScope;
};

export const RuleGroupBox = ({
  operator,
  nodes,
  addRule,
  addGroup,
  canAddGroup,
  remove,
  isNested,
  relation,
  childScope,
}: RuleGroupBoxProps) => {
  const children = nodes.map((child) => <RuleNode key={child.id} node={child} />);
  return (
    <div
      data-slot="rule-group"
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-muted/20',
        relation && 'border-l-2 border-l-primary',
        isNested && 'ml-3.5',
      )}
    >
      {relation ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-primary/10 px-2.5 py-2">
          {relation}
          <RuleRemoveButton onClick={remove} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/40 px-2.5 py-2">
        {relation ? <span className="text-xs text-muted-foreground">matching</span> : null}
        <RuleMatchToggle operator={operator} />
        <div className="ml-auto flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={addRule}>
            + Condition
          </Button>
          {canAddGroup ? (
            <Button type="button" variant="ghost" size="sm" onClick={addGroup}>
              + Group
            </Button>
          ) : null}
          {relation ? null : <RuleRemoveButton onClick={remove} />}
        </div>
      </div>
      <div className="flex flex-col gap-2 p-2.5">
        {childScope ? (
          <RuleBuilderScopeContext.Provider value={childScope}>
            {children}
          </RuleBuilderScopeContext.Provider>
        ) : (
          children
        )}
      </div>
    </div>
  );
};
