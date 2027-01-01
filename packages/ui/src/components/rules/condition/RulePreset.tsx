/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode, GroupNode, LeafNode } from '@inixiative/rules-builder';
import { RuleValueInput } from '@template/ui/components/rules/condition/RuleValueInput';
import { RemoveButton } from '@template/ui/components/rules/shared/RemoveButton';

export type RulePresetProps = {
  node: LeafNode | GroupNode | ArrayNode;
};

export const RulePreset = ({ node }: RulePresetProps) => {
  // why: a preset's own name already says what its only value is
  const hasOneValue = node.variables?.length === 1;
  return (
    <div
      data-slot="rule-preset"
      className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background p-2"
    >
      <span className="text-sm font-medium">{node.hoist?.label}</span>
      {node.variables?.map((variable) => (
        <span key={variable.path.join('.')} className="flex items-center gap-2 text-sm">
          {variable.label && !hasOneValue ? (
            <span className="text-muted-foreground">{variable.label}</span>
          ) : null}
          <RuleValueInput
            value={variable.value}
            label={hasOneValue ? node.hoist?.label : variable.label}
          />
        </span>
      ))}
      {node.remove ? <RemoveButton label="Remove rule" onClick={node.remove} /> : null}
    </div>
  );
};
