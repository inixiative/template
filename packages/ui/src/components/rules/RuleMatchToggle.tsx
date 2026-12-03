/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { GroupNode } from '@inixiative/rules-builder';
import { ToggleGroup, ToggleGroupItem } from '@template/ui/components/primitives/ToggleGroup';
import { startTransition } from 'react';

export type RuleMatchToggleProps = {
  operator: GroupNode['operator'];
};

export const RuleMatchToggle = ({ operator }: RuleMatchToggleProps) => (
  <ToggleGroup
    aria-label="Match all or any"
    size="sm"
    value={operator.value}
    onValueChange={(next) => startTransition(() => operator.set(next))}
  >
    <ToggleGroupItem value="all">ALL</ToggleGroupItem>
    <ToggleGroupItem value="any">ANY</ToggleGroupItem>
  </ToggleGroup>
);
