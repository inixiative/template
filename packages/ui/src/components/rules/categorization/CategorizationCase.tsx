/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { CategoryNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleNode } from '@template/ui/components/rules/condition/RuleNode';
import { RemoveButton } from '@template/ui/components/rules/shared/RemoveButton';
import { ValidationIssues } from '@template/ui/components/rules/value/ValidationIssues';
import { ValueNode } from '@template/ui/components/rules/value/ValueNode';

export type CategorizationCaseProps = {
  node: CategoryNode;
};

export const CategorizationCase = ({ node }: CategorizationCaseProps) => (
  <div
    data-slot="categorization-case"
    aria-invalid={node.issues.length > 0}
    className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 aria-[invalid=true]:border-destructive/60"
  >
    <div className="flex items-center gap-1">
      <span className="text-sm font-medium">Case {node.index + 1}</span>
      <div className="ml-auto flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Move case up"
          disabled={!node.moveUp}
          onClick={node.moveUp}
        >
          <Icon icon="lucide:arrow-up" className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Move case down"
          disabled={!node.moveDown}
          onClick={node.moveDown}
        >
          <Icon icon="lucide:arrow-down" className="size-4" />
        </Button>
        <RemoveButton label="Remove case" onClick={node.remove} />
      </div>
    </div>
    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">When</span>
    <RuleNode node={node.if} />
    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Then</span>
    <ValueNode node={node.then} />
    <ValidationIssues issues={node.issues} />
  </div>
);
