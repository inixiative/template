/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { BuilderNode } from '@inixiative/rules-builder';
import { RuleArray } from '@template/ui/components/rules/RuleArray';
import { RuleGroup } from '@template/ui/components/rules/RuleGroup';
import { RuleIf } from '@template/ui/components/rules/RuleIf';
import { RuleLeaf } from '@template/ui/components/rules/RuleLeaf';
import { RulePreset } from '@template/ui/components/rules/RulePreset';

export type RuleNodeProps = {
  node: BuilderNode;
};

export const RuleNode = ({ node }: RuleNodeProps) => {
  if (node.kind === 'if') return <RuleIf node={node} />;
  if (node.atomic) return <RulePreset node={node} />;
  if (node.kind === 'array') return <RuleArray node={node} />;
  if (node.kind === 'leaf') return <RuleLeaf node={node} />;
  return <RuleGroup node={node} />;
};
