/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ListValueNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { ValueNode } from '@template/ui/components/rules/ValueNode';

export type ValueListProps = {
  node: ListValueNode;
};

export const ValueListHeader = ({ node }: ValueListProps) => (
  <Checkbox
    checked={node.distinct.value}
    onChange={(event) => node.distinct.set(event.target.checked)}
    labelClassName="flex items-center gap-1.5 text-sm text-muted-foreground"
  >
    Distinct
  </Checkbox>
);

export const ValueListActions = ({ node }: ValueListProps) => (
  <Button type="button" variant="ghost" size="sm" onClick={node.addItem}>
    + Item
  </Button>
);

export const ValueListBody = ({ node }: ValueListProps) =>
  node.items.length > 0 ? (
    <div className="flex flex-col gap-2">
      {node.items.map((item) => (
        <ValueNode key={item.id} node={item} />
      ))}
    </div>
  ) : (
    <span className="text-sm text-muted-foreground">No items yet</span>
  );
