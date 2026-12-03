/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { LeafNode } from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { relativeDateWindowChoiceKey } from '@template/ui/lib/rules/relativeDateWindowChoiceKey';
import { RELATIVE_DATE_WINDOW_CHOICES } from '@template/ui/lib/rules/relativeDateWindowChoices';
import { startTransition } from 'react';

export type RuleRelativeDateSelectProps = {
  node: LeafNode;
};

export const RuleRelativeDateSelect = ({ node }: RuleRelativeDateSelectProps) => {
  const value = node.value;
  if (!value) return null;
  const currentKey = relativeDateWindowChoiceKey(value.current, 'allTime');
  const options = [
    ...RELATIVE_DATE_WINDOW_CHOICES.map(({ key, label }) => ({ value: key, label })),
    ...(currentKey === 'custom' ? [{ value: 'custom', label: 'custom window' }] : []),
  ];
  return (
    <Select
      aria-label="Window"
      options={options}
      value={currentKey}
      onChange={(next) => {
        const choice = RELATIVE_DATE_WINDOW_CHOICES.find((entry) => entry.key === next);
        if (!choice) return;
        startTransition(() => (choice.expression ? value.set(choice.expression) : node.remove()));
      }}
      placeholder="window"
      className="h-9 w-44"
    />
  );
};
