/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ArrayNode } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { RuleNode } from '@template/ui/components/rules/condition/RuleNode';
import { RuleWindow } from '@template/ui/components/rules/condition/RuleWindow';

export type RuleArrayBodyProps = {
  node: ArrayNode;
};

export const RuleArrayBody = ({ node }: RuleArrayBodyProps) => (
  <>
    {node.selectorClauses?.map((clause) => (
      <RuleNode key={clause.id} node={clause} />
    ))}
    {node.condition ? <RuleNode node={node.condition} /> : null}
    {node.filter && node.filter.children.length > 0 ? (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          Only elements where
          {node.removeFilter ? (
            <Button type="button" variant="link" size="sm" onClick={node.removeFilter}>
              clear
            </Button>
          ) : null}
        </div>
        <RuleNode node={node.filter} />
      </div>
    ) : null}
    {node.filter && node.filter.children.length === 0 ? (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={node.filter.addRule}
      >
        + Element filter
      </Button>
    ) : null}
    {node.window ? <RuleWindow windowControl={node.window} /> : null}
  </>
);
