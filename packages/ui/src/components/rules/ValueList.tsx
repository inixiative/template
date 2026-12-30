/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ListValueNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueNode } from '@template/ui/components/rules/ValueNode';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';

export type ValueListProps = {
  node: ListValueNode;
};

export const ValueList = ({ node }: ValueListProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;

  return (
    <div
      data-slot="value-list"
      aria-invalid={invalid}
      className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2.5 aria-[invalid=true]:border-destructive/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        <Checkbox
          checked={node.distinct.value}
          onChange={(event) => node.distinct.set(event.target.checked)}
          labelClassName="flex items-center gap-1.5 text-sm text-muted-foreground"
        >
          Distinct
        </Checkbox>
        <div className="ml-auto flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={node.addItem}>
            + Item
          </Button>
          {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
        </div>
      </div>
      {node.items.length > 0 ? (
        <div className="flex flex-col gap-2">
          {node.items.map((item) => (
            <ValueNode key={item.id} node={item} />
          ))}
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">No items yet</span>
      )}
      <ValueIssues issues={node.issues} />
    </div>
  );
};
