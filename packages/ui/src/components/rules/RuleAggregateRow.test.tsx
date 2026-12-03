/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { lastEmittedRule } from '@template/ui/test/rules/lastEmittedRule';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { pickSearchableOption } from '@template/ui/test/rules/pickSearchableOption';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

afterEach(cleanup);

const onChangeMock = () => mock((_value: RuleBuilderValue) => {});

const TASK_FIELD_LABELS = {
  'Task.points': { label: 'Points value' },
  'Task.createdAt': { label: 'Activity date' },
};
const TOTAL_POINTS_PRESET = {
  label: 'Total task points',
  container: 'root',
  condition: {
    field: 'tasks',
    aggregate: { mode: 'sum', field: 'points' },
    operator: 'greaterThanEquals',
    variable: {},
    condition: {
      field: 'createdAt',
      dateOperator: 'within',
      variable: { default: { this: 'year' } },
    },
  },
};
const DAYS_SINCE_ACTIVITY_PRESET = {
  label: 'Days since last activity',
  container: 'root',
  condition: {
    field: 'tasks',
    arrayOperator: 'none',
    condition: {
      field: 'createdAt',
      dateOperator: 'within',
      variable: { default: { ago: { days: 30 } } },
    },
  },
};
const presetDecoration = (...facets: unknown[]) =>
  ({ facets, labels: { fields: TASK_FIELD_LABELS } }) as unknown as Decoration;

describe('RuleAggregateRow and preset rows', () => {
  test('renders aggregate and date-window rules under their preset names', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={presetDecoration(TOTAL_POINTS_PRESET, DAYS_SINCE_ACTIVITY_PRESET)}
        onChange={onChange}
        defaultValue={
          {
            all: [
              { field: 'email', operator: 'endsWith', value: '@acme.com' },
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'greaterThanEquals',
                value: 100,
                condition: { field: 'createdAt', dateOperator: 'within', value: { this: 'year' } },
              },
              {
                field: 'tasks',
                arrayOperator: 'none',
                condition: {
                  field: 'createdAt',
                  dateOperator: 'within',
                  value: { ago: { days: 30 } },
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('Total task points')).toBeTruthy();
    expect(screen.getByText('Days since last activity')).toBeTruthy();
    expect(screen.getByLabelText('Points value')).toHaveProperty('value', '100');
    expect(screen.getByLabelText('Days')).toHaveProperty('value', '30');

    fireEvent.change(screen.getByLabelText('Points value'), { target: { value: '250' } });
    const emitted = lastEmittedRule(onChange);
    expect(emitted?.all).toHaveLength(3);
    expect(emitted?.all?.find((rule) => 'aggregate' in rule)?.value).toBe(250);
    expect(emitted?.all?.some((rule) => rule.arrayOperator === 'none')).toBe(true);
  });

  test('renders two bounds when an aggregate compares with between', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'between',
                value: [10, 20],
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.queryByLabelText('Threshold')).toBeNull();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '35' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toEqual([10, 35]);
  });

  test('an aggregate compared with exists takes no threshold', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={
          {
            all: [
              { field: 'tasks', aggregate: { mode: 'avg', field: 'points' }, operator: 'exists' },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText(/^Total /)).toBeTruthy();
    expect((screen.getByLabelText('Operator') as HTMLSelectElement).value).toBe('exists');
    expect(screen.queryByLabelText('Threshold')).toBeNull();
    expect(screen.queryByLabelText('From')).toBeNull();
  });

  test('a scalar left over from a single-value operator never reaches a between rule', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'between',
                value: 100,
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('From')).toHaveProperty('value', '');
    expect(screen.getByLabelText('To')).toHaveProperty('value', '');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '5' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toEqual([5, undefined]);
  });

  test('an empty aggregate bound keeps the dashed cue', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'between',
                value: [10],
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('From').hasAttribute('data-empty')).toBe(false);
    expect(screen.getByLabelText('To').hasAttribute('data-empty')).toBe(true);
  });

  test('a preset whose template compares with between gets paired bounds', () => {
    const onChange = onChangeMock();
    const { container } = render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        decoration={presetDecoration({
          label: 'Points banked',
          container: 'root',
          condition: {
            field: 'tasks',
            aggregate: { mode: 'sum', field: 'points' },
            operator: 'between',
            variable: {},
          },
        })}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'between',
                value: [10, 20],
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('Points banked')).toBeTruthy();
    const card = within(container.querySelector('[data-slot="rule-preset"]') as HTMLElement);
    expect(card.getByLabelText('From')).toHaveProperty('value', '10');
    fireEvent.change(card.getByLabelText('To'), { target: { value: '35' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toEqual([10, 35]);
  });

  test('an "all time" rule with its window cleared still renders under its preset name', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={presetDecoration(TOTAL_POINTS_PRESET, DAYS_SINCE_ACTIVITY_PRESET)}
        onChange={onChangeMock()}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'greaterThanEquals',
                value: 100,
                condition: { field: 'createdAt', dateOperator: 'within' },
              },
              {
                field: 'tasks',
                arrayOperator: 'none',
                condition: { field: 'createdAt', dateOperator: 'within' },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('Total task points')).toBeTruthy();
    expect(screen.getByText('Days since last activity')).toBeTruthy();
    expect(screen.getAllByText('pick a window')).toHaveLength(2);
  });

  test('picking a "last N days" window keeps the window picker, so it can go back to a named window', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={presetDecoration(TOTAL_POINTS_PRESET)}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'greaterThanEquals',
                value: 100,
                condition: { field: 'createdAt', dateOperator: 'within', value: { this: 'year' } },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    fireEvent.change(screen.getByLabelText('Activity date'), { target: { value: 'last60Days' } });
    expect(screen.getByLabelText('Days')).toHaveProperty('value', '60');

    fireEvent.change(screen.getByLabelText('Activity date'), { target: { value: 'thisYear' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toEqual({
      this: 'year',
    });
  });

  test('editing the day count rewrites the window, and clearing it reopens the slot', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={presetDecoration(DAYS_SINCE_ACTIVITY_PRESET)}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'none',
                condition: {
                  field: 'createdAt',
                  dateOperator: 'within',
                  value: { ago: { days: 30 } },
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    fireEvent.change(screen.getByLabelText('Days'), { target: { value: '45' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toEqual({
      ago: { days: 45 },
    });
    fireEvent.change(screen.getByLabelText('Days'), { target: { value: '' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toEqual({ ago: {} });
  });

  test('a variable slot with curated options writes the picked value', async () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        decoration={presetDecoration({
          label: 'Task points tier',
          container: 'root',
          condition: {
            field: 'tasks',
            arrayOperator: 'any',
            condition: {
              field: 'points',
              operator: 'equals',
              variable: { default: 10, options: [10, 50] },
            },
          },
        })}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: { field: 'points', operator: 'equals', value: 10 },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    await pickSearchableOption('Points value', '50');
    await waitFor(() =>
      expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toBe(50),
    );
  });

  test('an aggregate with no window gets one appended when the picker names it', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'greaterThanEquals',
                value: 100,
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    fireEvent.change(screen.getByLabelText('Window'), { target: { value: 'thisYear' } });
    const window = lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.find(
      (clause) => clause.dateOperator === 'within',
    );
    expect(window?.value).toEqual({ this: 'year' });
  });

  test('an aggregate no preset claims still renders the compact named row', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                aggregate: { mode: 'sum', field: 'points' },
                operator: 'greaterThanEquals',
                value: 100,
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText(/^Total /)).toBeTruthy();
    expect(screen.getByLabelText('Threshold')).toHaveProperty('value', '100');
    fireEvent.change(screen.getByLabelText('Threshold'), { target: { value: '250' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toBe(250);
  });

  test('a Boolean variable slot writes a real boolean', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        decoration={
          {
            facets: [
              {
                label: 'Completed tasks only',
                container: 'root',
                condition: {
                  field: 'tasks',
                  arrayOperator: 'any',
                  condition: {
                    field: 'completed',
                    operator: 'equals',
                    variable: { default: true },
                  },
                },
              },
            ],
            labels: { fields: { 'Task.completed': { label: 'Completed' } } },
          } as unknown as Decoration
        }
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: { field: 'completed', operator: 'equals', value: true },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('Completed tasks only')).toBeTruthy();
    const slot = screen.getByLabelText('Completed');
    expect(slot.tagName).not.toBe('INPUT');
    fireEvent.change(slot, { target: { value: 'false' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toBe(false);
  });

  test('a range variable slot keeps both bounds', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        decoration={presetDecoration({
          label: 'Task points between',
          container: 'root',
          condition: {
            field: 'tasks',
            arrayOperator: 'any',
            condition: { field: 'points', operator: 'between', variable: { default: [10, 20] } },
          },
        })}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: { field: 'points', operator: 'between', value: [10, 20] },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('From')).toHaveProperty('value', '10');
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '50' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.condition?.all?.[0]?.value).toEqual([10, 50]);
  });
});
