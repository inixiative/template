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

const sentence = { before: 'Include members who match', after: 'of these:' };
const EMAIL_CLAUSE = { field: 'email', operator: 'endsWith', value: '@acme.com' };
const emailRule = (combinator: 'all' | 'any') =>
  (combinator === 'all' ? { all: [EMAIL_CLAUSE] } : { any: [EMAIL_CLAUSE] }) as RuleBuilderValue;

describe('RuleSentenceRoot', () => {
  test('shows the lead-in with the all/any combinator before the first condition', () => {
    render(
      <RuleBuilder source={MEMBER_RULE_SOURCE} sentence={sentence} onChange={mock(() => {})} />,
    );
    expect(screen.getByText(/Include members who match/)).toBeTruthy();
    expect((screen.getByLabelText('Match') as HTMLSelectElement).value).toBe('all');
    expect(screen.getByRole('button', { name: /Add a condition/ })).toBeTruthy();
  });

  test('showLeadInWhenEmpty false defers the lead-in until a row exists', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sentence={{ ...sentence, showLeadInWhenEmpty: false }}
        onChange={mock(() => {})}
      />,
    );
    expect(screen.queryByText(/Include members who match/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Add a condition/ }));
    expect(screen.getByText(/Include members who match/)).toBeTruthy();
  });

  test('offers the "either/or" group under an "all" root', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sentence={sentence}
        defaultValue={emailRule('all')}
      />,
    );
    expect(screen.getByRole('button', { name: 'Add "either/or" group' })).toBeTruthy();
  });

  test('offers an "and" group under an "any" root, and adds it', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sentence={sentence}
        defaultValue={emailRule('any')}
        onChange={mock(() => {})}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Add "either/or" group' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add "and" group' }));
    expect(screen.getAllByLabelText('Match')).toHaveLength(2);
  });

  test('flipping the lead-in combinator swaps the group label', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sentence={sentence}
        defaultValue={emailRule('all')}
        onChange={mock(() => {})}
      />,
    );
    fireEvent.change(screen.getByLabelText('Match'), { target: { value: 'any' } });
    expect(screen.getByRole('button', { name: 'Add "and" group' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Match'), { target: { value: 'all' } });
    expect(screen.getByRole('button', { name: 'Add "either/or" group' })).toBeTruthy();
  });
});
