/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { IfNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';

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
      <RuleRemoveButton label="Remove if" onClick={node.remove} />
    </div>
    <RuleNode node={node.if} />
    <span className="text-sm font-medium">then</span>
    <RuleNode node={node.then} />
    {node.else ? (
      <>
        <span className="text-sm font-medium">otherwise</span>
        <RuleNode node={node.else} />
      </>
    ) : null}
    {node.addElse ? (
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={node.addElse}>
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
  </div>
);
