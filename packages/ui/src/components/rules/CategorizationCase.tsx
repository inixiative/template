/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { CategoryNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueNode } from '@template/ui/components/rules/ValueNode';

export type CategorizationCaseProps = {
  category: CategoryNode;
};

export const CategorizationCase = ({ category }: CategorizationCaseProps) => (
  <div
    data-slot="categorization-case"
    aria-invalid={category.issues.length > 0}
    className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 aria-[invalid=true]:border-destructive/60"
  >
    <div className="flex items-center gap-1">
      <span className="text-sm font-medium">Case {category.index + 1}</span>
      <div className="ml-auto flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Move case up"
          disabled={!category.moveUp}
          onClick={category.moveUp}
        >
          <Icon icon="lucide:arrow-up" className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Move case down"
          disabled={!category.moveDown}
          onClick={category.moveDown}
        >
          <Icon icon="lucide:arrow-down" className="size-4" />
        </Button>
        <RuleRemoveButton label="Remove case" onClick={category.remove} />
      </div>
    </div>
    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">When</span>
    <RuleNode node={category.if} />
    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Then</span>
    <ValueNode node={category.then} />
    <ValueIssues issues={category.issues} />
  </div>
);
