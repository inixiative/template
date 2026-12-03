/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { BuilderNode, IfNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleIfSlot } from '@template/ui/components/rules/RuleIfSlot';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { cn } from '@template/ui/lib/utils';
import type { ReactNode } from 'react';

export type RuleIfRowProps = {
  node: IfNode;
  renderNode: (node: BuilderNode) => ReactNode;
};

export const RuleIfRow = ({ node, renderNode }: RuleIfRowProps) => (
  <div
    data-slot="rule-if"
    className={cn(
      'overflow-hidden rounded-lg border border-border bg-muted/20',
      node.depth > 0 && 'ml-3.5',
    )}
  >
    <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-2.5 py-2 text-sm">
      Conditional
      <RuleRemoveButton onClick={node.remove} />
    </div>
    <div className="flex flex-col divide-y divide-border">
      <RuleIfSlot label="If" node={node.if} renderNode={renderNode} />
      <RuleIfSlot label="Then" node={node.then} renderNode={renderNode} />
      {node.else ? (
        <RuleIfSlot
          label="Otherwise"
          node={node.else}
          remove={node.removeElse}
          renderNode={renderNode}
        />
      ) : null}
    </div>
    {node.addElse ? (
      <div className="border-t border-border px-2.5 py-1.5">
        <Button type="button" variant="ghost" size="sm" onClick={node.addElse}>
          <Icon icon="lucide:plus" className="mr-1 size-3.5" />
          Otherwise
        </Button>
      </div>
    ) : null}
  </div>
);
