/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

const PATH_RULE = { field: 'region', operator: 'contains', path: 'email' } as RuleBuilderValue;

describe('RuleOperatorValue field-to-field comparison', () => {
  test('names the compared field and offers no value editor', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={PATH_RULE}
        decoration={
          {
            facets: [],
            labels: { fields: { 'Member.email': { label: 'Email address' } } },
          } as Decoration
        }
      />,
    );
    expect(screen.getByText('compared to')).toBeTruthy();
    expect(screen.getByText('Email address')).toBeTruthy();
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  test('falls back to the raw path when the decoration does not name it', () => {
    render(<RuleBuilder source={MEMBER_RULE_SOURCE} defaultValue={PATH_RULE} />);
    expect(screen.getByText('email')).toBeTruthy();
  });

  test('names the compared field inside a relation card', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={
          {
            field: 'tasks',
            arrayOperator: 'any',
            condition: { field: 'name', operator: 'contains', path: 'region' },
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('compared to')).toBeTruthy();
  });

  test('leaves a literal sibling editable when it shares field and operator', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={
          {
            all: [
              { field: 'region', operator: 'contains', path: 'email' },
              { field: 'region', operator: 'contains', value: 'EMEA' },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByDisplayValue('EMEA')).toBeTruthy();
    expect(screen.getAllByText('compared to')).toHaveLength(1);
  });

  test('keeps an ambiguous operand read-only', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={
          {
            all: [
              { field: 'region', operator: 'contains', path: 'email' },
              { field: 'region', operator: 'contains', path: 'jobTitle' },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getAllByText('compared to')).toHaveLength(2);
    expect(screen.getAllByText('another field')).toHaveLength(2);
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  test('leaves an ordinary literal comparison editable', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={{ field: 'region', operator: 'contains', value: 'EMEA' } as RuleBuilderValue}
      />,
    );
    expect(screen.queryByText('compared to')).toBeNull();
    expect(screen.getByDisplayValue('EMEA')).toBeTruthy();
  });
});
