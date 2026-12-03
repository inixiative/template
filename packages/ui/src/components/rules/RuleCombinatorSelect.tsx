/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { GroupNode } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { startTransition } from 'react';

const COMBINATOR_OPTIONS = [
  { value: 'all', label: 'all' },
  { value: 'any', label: 'any' },
] as const;

export type RuleCombinatorSelectProps = {
  operator: GroupNode['operator'];
};

export const RuleCombinatorSelect = ({ operator }: RuleCombinatorSelectProps) => (
  <Select
    aria-label="Match"
    options={COMBINATOR_OPTIONS}
    value={operator.value}
    onChange={(next) => startTransition(() => operator.set(next))}
    className="h-7 w-fit border-none bg-primary/10 px-2 py-0 font-semibold text-primary"
  />
);
