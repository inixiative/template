/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueNode as ValueNodeDescriptor } from '@inixiative/rules-builder';
import { ValueAggregate } from '@template/ui/components/rules/ValueAggregate';
import { ValueIf } from '@template/ui/components/rules/ValueIf';
import { ValueList } from '@template/ui/components/rules/ValueList';
import { ValueLiteral } from '@template/ui/components/rules/ValueLiteral';
import { ValueSource } from '@template/ui/components/rules/ValueSource';

export type ValueNodeProps = {
  node: ValueNodeDescriptor;
};

export const ValueNode = ({ node }: ValueNodeProps) => {
  if (node.kind === 'source') return <ValueSource node={node} />;
  if (node.kind === 'aggregate') return <ValueAggregate node={node} />;
  if (node.kind === 'if') return <ValueIf node={node} />;
  if (node.kind === 'list') return <ValueList node={node} />;
  return <ValueLiteral node={node} />;
};
