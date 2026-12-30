/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfValueNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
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
      {node.else ? (
        <>
          <span className="text-sm font-medium">otherwise</span>
          <ValueNode node={node.else} />
        </>
      ) : null}
      {node.addElse ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={node.addElse}
        >
          + Otherwise
        </Button>
      ) : null}
      {node.removeElse ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={node.removeElse}
        >
          Remove otherwise
        </Button>
      ) : null}
      <ValueIssues issues={node.issues} />
    </div>
  );
};
