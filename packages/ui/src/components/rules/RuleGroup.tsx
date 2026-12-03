/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { GroupNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { cn } from '@template/ui/lib/utils';

const MATCH_OPTIONS: { value: GroupNode['operator']['value']; label: string }[] = [
  { value: 'all', label: 'All of' },
  { value: 'any', label: 'Any of' },
];

export type RuleGroupProps = {
  node: GroupNode;
};

export const RuleGroup = ({ node }: RuleGroupProps) => (
  <div
    data-slot="rule-group"
    className={cn(
      'flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2.5',
      node.depth > 0 && 'ml-4',
    )}
  >
    <div className="flex flex-wrap items-center gap-2">
      {(node.hoist?.label ?? node.label) ? (
        <span className="text-sm font-medium">{node.hoist?.label ?? node.label}</span>
      ) : null}
      <Select
        aria-label="Match"
        className="w-28"
        options={MATCH_OPTIONS}
        value={node.operator.value}
        onChange={node.operator.set}
      />
      <span className="text-sm text-muted-foreground">these rules</span>
      <div className="ml-auto flex items-center gap-1">
        <Button type="button" variant="ghost" size="sm" onClick={node.addRule}>
          + Rule
        </Button>
        {node.canAddGroup ? (
          <Button type="button" variant="ghost" size="sm" onClick={node.addGroup}>
            + Group
          </Button>
        ) : null}
        {node.remove ? <RuleRemoveButton label="Remove group" onClick={node.remove} /> : null}
      </div>
    </div>
    {node.selectorClauses?.map((clause) => (
      <RuleNode key={clause.id} node={clause} />
    ))}
    {node.children.map((child) => (
      <RuleNode key={child.id} node={child} />
    ))}
  </div>
);
