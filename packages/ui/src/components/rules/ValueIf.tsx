/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfValueNode } from '@inixiative/rules-builder';
import { RuleElseBranch } from '@template/ui/components/rules/RuleElseBranch';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { ValueNode } from '@template/ui/components/rules/ValueNode';

export type ValueIfBodyProps = {
  node: IfValueNode;
};

export const ValueIfBody = ({ node }: ValueIfBodyProps) => (
  <>
    <RuleNode node={node.if} />
    <span className="text-sm font-medium">then</span>
    <ValueNode node={node.then} />
    <RuleElseBranch addElse={node.addElse} removeElse={node.removeElse}>
      {node.else ? <ValueNode node={node.else} /> : null}
    </RuleElseBranch>
  </>
);
