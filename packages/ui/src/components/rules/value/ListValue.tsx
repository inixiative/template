/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ListValueNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { ValueNode } from '@template/ui/components/rules/value/ValueNode';

export type ListValueProps = {
  node: ListValueNode;
};

export const ListValueHeader = ({ node }: ListValueProps) => (
  <Checkbox
    checked={node.distinct.value}
    onChange={(event) => node.distinct.set(event.target.checked)}
    labelClassName="flex items-center gap-1.5 text-sm text-muted-foreground"
  >
    Distinct
  </Checkbox>
);

export const ListValueActions = ({ node }: ListValueProps) => (
  <Button type="button" variant="ghost" size="sm" onClick={node.addItem}>
    + Item
  </Button>
);

export const ListValueBody = ({ node }: ListValueProps) =>
  node.items.length > 0 ? (
    <div className="flex flex-col gap-2">
      {node.items.map((item) => (
        <ValueNode key={item.id} node={item} />
      ))}
    </div>
  ) : (
    <span className="text-sm text-muted-foreground">No items yet</span>
  );
