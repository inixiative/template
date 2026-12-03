/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode, GroupNode, LeafNode } from '@inixiative/rules-builder';
import { RuleLiteralValue } from '@template/ui/components/rules/RuleLiteralValue';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';

export type RulePresetProps = {
  node: LeafNode | GroupNode | ArrayNode;
};

export const RulePreset = ({ node }: RulePresetProps) => (
  <div
    data-slot="rule-preset"
    className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background p-2"
  >
    <span className="text-sm font-medium">{node.hoist?.label}</span>
    {node.variables?.map((variable) => (
      <span key={variable.path.join('.')} className="flex items-center gap-2 text-sm">
        {variable.label ? <span className="text-muted-foreground">{variable.label}</span> : null}
        <RuleLiteralValue value={variable.value} />
      </span>
    ))}
    {node.remove ? <RuleRemoveButton onClick={node.remove} /> : null}
  </div>
);
