/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */

import type { Condition } from '@inixiative/json-rules';
import {
  type ArrayNode,
  addRule,
  asGroupRoot,
  getNode,
  type LeafNode,
  setNode,
} from '@inixiative/rules-builder';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleBuilderTreeContext } from '@template/ui/components/rules/RuleBuilderTreeContext';
import { relativeDateWindowChoiceKey } from '@template/ui/lib/rules/relativeDateWindowChoiceKey';
import { RELATIVE_DATE_WINDOW_CHOICES } from '@template/ui/lib/rules/relativeDateWindowChoices';
import { startTransition, useContext, useRef } from 'react';

const DEFAULT_DATE_FIELD = 'createdAt';

export type RuleDateWindowControlProps = {
  node: ArrayNode;
  leaf?: LeafNode;
};

export const RuleDateWindowControl = ({ node, leaf }: RuleDateWindowControlProps) => {
  const { value: tree, setCondition } = useContext(RuleBuilderTreeContext);
  const currentKey = relativeDateWindowChoiceKey(leaf?.value?.current, 'allTime');
  const options = [
    ...RELATIVE_DATE_WINDOW_CHOICES.map(({ key, label }) => ({ value: key, label })),
    ...(currentKey === 'custom' ? [{ value: 'custom', label: 'custom window' }] : []),
  ];
  const fieldRef = useRef(DEFAULT_DATE_FIELD);
  if (leaf?.field?.value) fieldRef.current = String(leaf.field.value);

  const setWindow = (key: string) => {
    const choice = RELATIVE_DATE_WINDOW_CHOICES.find((entry) => entry.key === key);
    if (!choice) return;
    if (leaf) {
      leaf.value?.set(choice.expression);
      return;
    }
    if (!choice.expression || tree == null || !setCondition) return;
    const target = getNode(tree, node.path) as Record<string, unknown> | undefined;
    if (!target || target.field !== node.field.value) return;
    const conditionPath = [...node.path, 'condition' as const];
    const grouped = setNode(tree, conditionPath, asGroupRoot(getNode(tree, conditionPath)));
    const clause: Condition = {
      field: fieldRef.current,
      dateOperator: 'within',
      value: choice.expression,
    };
    setCondition(addRule(grouped, conditionPath, clause));
  };

  return (
    <Select
      aria-label="Window"
      options={options}
      value={currentKey}
      onChange={(next) => startTransition(() => setWindow(next))}
      placeholder="window"
      className="h-9 w-44"
    />
  );
};
