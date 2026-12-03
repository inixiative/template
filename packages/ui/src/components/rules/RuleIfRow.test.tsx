/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('RuleIfRow', () => {
  test('renders an implication as its if and then slots, and adds the otherwise slot', () => {
    const onChange = mock((_value: RuleBuilderValue) => {});
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            if: { field: 'region', operator: 'equals', value: 'EMEA' },
            // biome-ignore lint/suspicious/noThenProperty: a json-rules implication is keyed `then`
            then: { field: 'points', operator: 'greaterThan', value: 10 },
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('If')).toBeTruthy();
    expect(screen.getByText('Then')).toBeTruthy();
    expect(screen.getByDisplayValue('EMEA')).toBeTruthy();
    expect(screen.getByDisplayValue('10')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Otherwise' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ else: { all: [] } }));
  });
});
