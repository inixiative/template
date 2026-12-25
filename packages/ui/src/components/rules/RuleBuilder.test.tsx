/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { Condition } from '@inixiative/json-rules';
import type { Facet, FacetCondition, RuleBuilderSource } from '@inixiative/rules-builder';
import { RuleBuilder } from '@template/ui/components/rules/RuleBuilder';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const map: RuleBuilderSource['maps'][string] = {
  models: {
    Member: {
      fields: {
        email: { kind: 'scalar', type: 'String' },
        points: { kind: 'scalar', type: 'Int' },
        active: { kind: 'scalar', type: 'Boolean' },
        joinedAt: { kind: 'scalar', type: 'DateTime' },
        tasks: { kind: 'object', type: 'Task', isList: true },
      },
    },
    Task: {
      fields: {
        name: { kind: 'scalar', type: 'String' },
        completed: { kind: 'scalar', type: 'Boolean' },
      },
    },
  },
};

const source: RuleBuilderSource = {
  mapName: 'app',
  model: 'Member',
  maps: { app: map },
  narrowing: {
    root: {
      picks: ['email', 'points', 'active', 'joinedAt'],
      relations: { tasks: { picks: ['name', 'completed'] } },
    },
  },
};

const lastRule = (onChange: ReturnType<typeof mock>) =>
  onChange.mock.calls.at(-1)?.[0] as Condition | undefined;

describe('RuleBuilder', () => {
  test('renders a field, a readable operator and a typed value for each rule', () => {
    render(
      <RuleBuilder
        source={source}
        defaultValue={{
          all: [
            { field: 'email', operator: 'endsWith', value: '@acme.com' },
            { field: 'points', operator: 'greaterThan', value: 100 },
          ],
        }}
      />,
    );

    expect(screen.getAllByLabelText('Field')).toHaveLength(2);
    expect(screen.getByDisplayValue('@acme.com')).toBeTruthy();
    expect(screen.getByDisplayValue('100').getAttribute('type')).toBe('number');
    expect(screen.getByLabelText('Match')).toHaveProperty('value', 'all');
  });

  test('adds a rule and a group, and switches all to any', () => {
    const onChange = mock((_rule: Condition) => {});
    render(<RuleBuilder source={source} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '+ Rule' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Group' }));
    expect(screen.getAllByLabelText('Match')).toHaveLength(2);

    fireEvent.change(screen.getAllByLabelText('Match')[0] as HTMLElement, {
      target: { value: 'any' },
    });
    expect(lastRule(onChange)).toMatchObject({ any: expect.any(Array) });
  });

  test('edits the operator and the value of a rule', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{ all: [{ field: 'points', operator: 'equals', value: 1 }] }}
      />,
    );

    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'greaterThan' } });
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '7' } });

    expect(lastRule(onChange)).toMatchObject({
      all: [{ field: 'points', operator: 'greaterThan', value: 7 }],
    });
  });

  test('renders a list rule with its operator, count and the rules on each item', () => {
    render(
      <RuleBuilder
        source={source}
        defaultValue={{
          all: [
            {
              field: 'tasks',
              arrayOperator: 'atLeast',
              count: 2,
              condition: { all: [{ field: 'completed', operator: 'equals', value: true }] },
            },
          ],
        }}
      />,
    );

    expect(screen.getByLabelText('Array operator')).toHaveProperty('value', 'atLeast');
    expect(screen.getByLabelText('Count')).toHaveProperty('value', '2');
    expect(screen.getByLabelText('Array field')).toBeTruthy();
    expect(screen.getAllByLabelText('Field')).toHaveLength(1);
  });

  test('writes a rolling date window', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [{ field: 'joinedAt', dateOperator: 'within', value: { ago: { days: 30 } } }],
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'weeks' } });

    expect(lastRule(onChange)).toEqual({
      all: [{ field: 'joinedAt', dateOperator: 'within', value: { ago: { weeks: 7 } } }],
    });
  });

  test('shows the amount the rule will use after switching back to a rolling window', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [{ field: 'joinedAt', dateOperator: 'within', value: { ago: { days: 30 } } }],
        }}
      />,
    );
    fireEvent.change(screen.getByLabelText('Relative to'), { target: { value: 'last' } });
    fireEvent.change(screen.getByLabelText('Relative to'), { target: { value: 'ago' } });
    expect(lastRule(onChange)).toMatchObject({ all: [{ value: { ago: { days: 1 } } }] });
    const amount = screen.getByLabelText('Amount');
    expect(amount).toHaveProperty('value', '1');
    fireEvent.change(amount, { target: { value: '' } });
    expect(amount).toHaveProperty('value', '');
    fireEvent.blur(amount);
    expect(amount).toHaveProperty('value', '1');
  });

  test('preserves later sort keys when changing the first direction', () => {
    const onChange = mock((_rule: Condition) => {});
    const tieBreaker = { field: 'completed', dir: 'desc' } as const;
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [
            {
              field: 'tasks',
              arrayOperator: 'any',
              take: 3,
              orderBy: [{ field: 'name', dir: 'asc' }, tieBreaker],
              condition: { all: [{ field: 'completed', operator: 'equals', value: true }] },
            },
          ],
        }}
      />,
    );
    fireEvent.change(screen.getByLabelText('Sort direction'), { target: { value: 'desc' } });
    expect(lastRule(onChange)).toMatchObject({
      all: [{ orderBy: [{ field: 'name', dir: 'desc' }, tieBreaker] }],
    });
    fireEvent.change(screen.getByLabelText('Order by'), { target: { value: 'completed' } });
    expect(lastRule(onChange)).toMatchObject({ all: [{ orderBy: [tieBreaker] }] });
  });

  test('clearing the order hides direction and a new order starts ascending', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [
            {
              field: 'tasks',
              arrayOperator: 'any',
              take: 3,
              orderBy: [{ field: 'name', dir: 'desc' }],
              condition: {
                all: [{ field: 'completed', operator: 'equals', value: true }],
              },
            },
          ],
        }}
      />,
    );
    const field = screen.getByLabelText('Order by');
    fireEvent.change(field, { target: { value: '' } });
    expect(screen.queryByLabelText('Sort direction')).toBeNull();
    expect(lastRule(onChange)).not.toHaveProperty('all.0.orderBy');
    fireEvent.change(field, { target: { value: 'completed' } });
    expect(screen.getByLabelText('Sort direction')).toHaveProperty('value', 'asc');
    expect(lastRule(onChange)).toMatchObject({
      all: [{ take: 3, orderBy: [{ field: 'completed', dir: 'asc' }] }],
    });
  });

  test('shows a saved bare path and switches to a binding', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [{ field: 'email', operator: 'equals', path: 'previousEmail' }],
        }}
      />,
    );
    expect(screen.getByText('previousEmail')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Compare to'), {
      target: { value: 'bind' },
    });
    expect(lastRule(onChange)).toMatchObject({ all: [{ bind: '' }] });
    expect(lastRule(onChange)).not.toHaveProperty('all.0.path');
  });

  test('removes a rule', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{ all: [{ field: 'active', operator: 'equals', value: true }] }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove rule' }));
    expect(lastRule(onChange)).toEqual({ all: [] });
  });

  test('keeps commas and spaces while a list is typed', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{ all: [{ field: 'email', operator: 'in', value: [] }] }}
      />,
    );

    const input = screen.getByLabelText('Value');
    fireEvent.change(input, { target: { value: 'New York,' } });
    expect(input).toHaveProperty('value', 'New York,');
    fireEvent.change(input, { target: { value: 'New York, Paris' } });

    expect(lastRule(onChange)).toMatchObject({
      all: [{ field: 'email', operator: 'in', value: ['New York', 'Paris'] }],
    });
  });

  test('shows the window of a list rule with no element filter', () => {
    render(
      <RuleBuilder
        source={source}
        defaultValue={{
          all: [
            {
              field: 'tasks',
              arrayOperator: 'any',
              take: 3,
              condition: { all: [{ field: 'completed', operator: 'equals', value: true }] },
            },
          ],
        }}
      />,
    );

    expect(screen.getByLabelText('Take')).toHaveProperty('value', '3');
  });

  test('shows a date window it cannot edit as it is, and never rewrites it unasked', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [
            { field: 'joinedAt', dateOperator: 'within', value: { ago: { months: 1, days: 2 } } },
          ],
        }}
      />,
    );

    expect(screen.getByText('{"ago":{"months":1,"days":2}}')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Amount')).toHaveProperty('value', '30');
  });

  test('keeps the unit of a rolling window in hours', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [{ field: 'joinedAt', dateOperator: 'within', value: { ago: { hours: 6 } } }],
        }}
      />,
    );

    expect(screen.getByLabelText('Unit')).toHaveProperty('value', 'hours');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '8' } });
    expect(lastRule(onChange)).toEqual({
      all: [{ field: 'joinedAt', dateOperator: 'within', value: { ago: { hours: 8 } } }],
    });
  });

  test('writes a relative date for before and after', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          all: [{ field: 'joinedAt', dateOperator: 'before', value: '2026-01-01' }],
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText('Date form'), { target: { value: 'relative' } });

    expect(lastRule(onChange)).toMatchObject({
      all: [{ field: 'joinedAt', dateOperator: 'before', value: { ago: { days: 30 } } }],
    });
  });

  test('names a decorated field by its facet label', () => {
    render(
      <RuleBuilder
        source={source}
        decoration={{ facets: [{ path: 'email', label: 'Work email' }] }}
        defaultValue={{ all: [{ field: 'email', operator: 'equals', value: 'a@acme.com' }] }}
      />,
    );

    expect(screen.getByLabelText('Field').textContent).toContain('Work email');
  });

  test('normalizes invalid numeric list tokens on blur', () => {
    const onChange = mock((_rule: Condition) => {});
    render(
      <RuleBuilder
        source={source}
        onChange={onChange}
        defaultValue={{ all: [{ field: 'points', operator: 'in', value: [1] }] }}
      />,
    );

    const input = screen.getByLabelText('Value');
    fireEvent.change(input, { target: { value: '1, nope, 2' } });
    expect(input).toHaveProperty('value', '1, nope, 2');
    expect(lastRule(onChange)).toMatchObject({
      all: [{ field: 'points', operator: 'in', value: [1, 2] }],
    });
    fireEvent.blur(input);
    expect(input).toHaveProperty('value', '1, 2');
  });

  test('hides the inline array operator for a hoisted collection facet', () => {
    render(
      <RuleBuilder
        source={source}
        decoration={{
          facets: [
            {
              path: 'tasks',
              label: 'Completed tasks',
              where: { field: 'completed', operator: 'equals', value: true },
            },
          ],
        }}
        defaultValue={{
          all: [
            {
              field: 'tasks',
              arrayOperator: 'any',
              condition: {
                all: [
                  { field: 'completed', operator: 'equals', value: true },
                  { field: 'name', operator: 'equals', value: 'Ship' },
                ],
              },
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('Completed tasks')).toBeTruthy();
    expect(screen.queryByLabelText('Array operator')).toBeNull();
  });

  test('calls a field by its own name in words, unless the decoration names it', () => {
    const rule: Condition = {
      all: [
        { field: 'joinedAt', dateOperator: 'within', value: { ago: { days: 30 } } },
        {
          field: 'tasks',
          arrayOperator: 'any',
          condition: { all: [{ field: 'completed', operator: 'equals', value: true }] },
        },
      ],
    };
    render(<RuleBuilder source={source} defaultValue={rule} />);
    expect(screen.getByText('Joined at')).toBeTruthy();
    expect(screen.getByLabelText('Array field').textContent).toBe('Tasks');
    cleanup();

    render(
      <RuleBuilder
        source={source}
        defaultValue={rule}
        decoration={{
          facets: [],
          labels: {
            models: { 'Member.joinedAt': { label: 'Member since' }, Task: { label: 'To-dos' } },
          },
        }}
      />,
    );
    expect(screen.getByText('Member since')).toBeTruthy();
    expect(screen.getByLabelText('Array field').textContent).toBe('To-dos');
    cleanup();

    render(
      <RuleBuilder
        source={source}
        defaultValue={rule}
        decoration={{
          facets: [],
          labels: {
            models: { 'Member.joinedAt': { icon: 'lucide:clock' }, Task: { icon: 'lucide:check' } },
          },
        }}
      />,
    );
    expect(screen.getByText('Joined at')).toBeTruthy();
    expect(screen.getByLabelText('Array field').textContent).toContain('Tasks');
  });

  test('names each value of a preset only when it has more than one', () => {
    const pointsOver: FacetCondition = { field: 'points', operator: 'greaterThan', variable: {} };
    const facets: Facet[] = [
      { label: 'Has points over', condition: pointsOver },
      {
        label: 'Is a regular',
        condition: { all: [pointsOver, { field: 'email', operator: 'endsWith', variable: {} }] },
      },
    ];
    render(
      <RuleBuilder
        source={source}
        decoration={{ facets }}
        defaultValue={{
          all: [
            { field: 'points', operator: 'greaterThan', value: 5 },
            {
              all: [
                { field: 'points', operator: 'greaterThan', value: 9 },
                { field: 'email', operator: 'endsWith', value: '@acme.com' },
              ],
            },
          ],
        }}
      />,
    );

    expect(screen.getByLabelText('Has points over')).toHaveProperty('value', '5');
    expect(screen.getAllByText('Points')).toHaveLength(1);
    expect(screen.getByLabelText('Points')).toHaveProperty('value', '9');
    expect(screen.getByLabelText('Email')).toHaveProperty('value', '@acme.com');
  });
});
