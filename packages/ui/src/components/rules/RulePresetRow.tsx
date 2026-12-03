/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode, GroupNode, LeafNode } from '@inixiative/rules-builder';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RulePresetChip } from '@template/ui/components/rules/RulePresetChip';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleVariableSlotControl } from '@template/ui/components/rules/RuleVariableSlotControl';
import { ruleRowClassName } from '@template/ui/lib/rules/ruleRowClassName';
import { useContext } from 'react';

export type RulePresetRowProps = {
  node: ArrayNode | GroupNode | LeafNode;
};

export const RulePresetRow = ({ node }: RulePresetRowProps) => {
  const { sentence } = useContext(RuleBuilderScopeContext);
  return (
    <div data-slot="rule-preset" className={ruleRowClassName(sentence)}>
      <RulePresetChip icon={node.hoist?.icon} label={node.hoist?.label ?? ''} />
      {(node.variables ?? []).map((slot) => (
        <RuleVariableSlotControl key={JSON.stringify(slot.path)} slot={slot} />
      ))}
      {node.remove ? <RuleRemoveButton onClick={node.remove} /> : null}
    </div>
  );
};
