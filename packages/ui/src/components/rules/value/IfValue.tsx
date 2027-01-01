/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfValueNode } from '@inixiative/rules-builder';
import { RuleNode } from '@template/ui/components/rules/condition/RuleNode';
import { ElseBranch } from '@template/ui/components/rules/shared/ElseBranch';
import { ValueNode } from '@template/ui/components/rules/value/ValueNode';

export type IfValueBodyProps = {
  node: IfValueNode;
};

export const IfValueBody = ({ node }: IfValueBodyProps) => (
  <>
    <RuleNode node={node.if} />
    <span className="text-sm font-medium">then</span>
    <ValueNode node={node.then} />
    <ElseBranch addElse={node.addElse} removeElse={node.removeElse}>
      {node.else ? <ValueNode node={node.else} /> : null}
    </ElseBranch>
  </>
);
