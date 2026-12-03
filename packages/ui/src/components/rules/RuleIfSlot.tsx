/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { BuilderNode } from '@inixiative/rules-builder';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import type { ReactNode } from 'react';

export type RuleIfSlotProps = {
  label: string;
  node: BuilderNode;
  remove?: () => void;
  renderNode: (node: BuilderNode) => ReactNode;
};

export const RuleIfSlot = ({ label, node, remove, renderNode }: RuleIfSlotProps) => (
  <div data-slot="rule-if-slot" className="flex flex-col gap-2 p-2.5">
    <div className="flex items-center gap-2 text-xs font-medium uppercase text-muted-foreground">
      {label}
      {remove ? <RuleRemoveButton onClick={remove} /> : null}
    </div>
    {renderNode(node)}
  </div>
);
