/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfNode } from '@inixiative/rules-builder';
import { RuleNode } from '@template/ui/components/rules/condition/RuleNode';
import { ElseBranch } from '@template/ui/components/rules/shared/ElseBranch';
import { RemoveButton } from '@template/ui/components/rules/shared/RemoveButton';

export type RuleIfProps = {
  node: IfNode;
};

export const RuleIf = ({ node }: RuleIfProps) => (
  <div
    data-slot="rule-if"
    aria-invalid={!node.valid}
    className="flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-muted-foreground p-2.5 aria-[invalid=true]:border-destructive/60"
  >
    <div className="flex items-center gap-2 text-sm font-medium">
      If
      <RemoveButton label="Remove if" onClick={node.remove} />
    </div>
    <RuleNode node={node.if} />
    <span className="text-sm font-medium">then</span>
    <RuleNode node={node.then} />
    <ElseBranch addElse={node.addElse} removeElse={node.removeElse}>
      {node.else ? <RuleNode node={node.else} /> : null}
    </ElseBranch>
  </div>
);
