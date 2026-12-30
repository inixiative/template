/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfValueNode } from '@inixiative/rules-builder';
import { RuleElseBranch } from '@template/ui/components/rules/RuleElseBranch';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueNode } from '@template/ui/components/rules/ValueNode';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';

export type ValueIfProps = {
  node: IfValueNode;
};

export const ValueIf = ({ node }: ValueIfProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;

  return (
    <div
      data-slot="value-if"
      aria-invalid={invalid}
      className="flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-muted-foreground bg-muted/20 p-2.5 aria-[invalid=true]:border-destructive/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        <span className="text-sm font-medium">If</span>
        {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
      </div>
      <RuleNode node={node.if} />
      <span className="text-sm font-medium">then</span>
      <ValueNode node={node.then} />
      <RuleElseBranch addElse={node.addElse} removeElse={node.removeElse}>
        {node.else ? <ValueNode node={node.else} /> : null}
      </RuleElseBranch>
      <ValueIssues issues={node.issues} />
    </div>
  );
};
