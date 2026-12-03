/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { conditionSummary } from '@template/ui/lib/rules/conditionSummary';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

const scope = {
  operatorLabels: { between: 'is between', in: 'is one of' },
} as unknown as RuleBuilderScope;
const leaf = (operator: string, shape: string, current: unknown) =>
  ({
    kind: 'leaf',
    field: { value: 'points', options: [{ value: 'points', label: 'Points' }] },
    operator: { value: operator },
    value: { current, shape },
  }) as unknown as Parameters<typeof conditionSummary>[0];

describe('conditionSummary', () => {
  test('joins a range on "and"', () => {
    expect(conditionSummary(leaf('between', 'range', [10, 20]), scope)).toBe(
      'Points is between 10 and 20',
    );
  });

  test('joins a list on a comma', () => {
    expect(conditionSummary(leaf('in', 'array', [10, 20]), scope)).toBe('Points is one of 10, 20');
  });
});
