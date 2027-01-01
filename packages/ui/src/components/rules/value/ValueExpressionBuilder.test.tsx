/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { ValueExpression } from '@inixiative/json-rules';
import type { RuleBuilderSource } from '@inixiative/rules-builder';
import { ValueExpressionBuilder } from '@template/ui/components/rules/value/ValueExpressionBuilder';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const map: RuleBuilderSource['maps'][string] = {
  models: {
    Account: {
      fields: {
        tier: { kind: 'scalar', type: 'String' },
        seats: { kind: 'scalar', type: 'Int' },
        active: { kind: 'scalar', type: 'Boolean' },
        renewedAt: { kind: 'scalar', type: 'DateTime' },
        owner: { kind: 'object', type: 'User' },
        deals: { kind: 'object', type: 'Deal', isList: true },
      },
    },
    User: {
      fields: {
        email: { kind: 'scalar', type: 'String' },
      },
    },
    Deal: {
      fields: {
        amount: { kind: 'scalar', type: 'Float' },
        stage: { kind: 'scalar', type: 'String' },
      },
    },
  },
};

const source: RuleBuilderSource = {
  mapName: 'app',
  model: 'Account',
  maps: { app: map },
  narrowing: {
    root: {
      picks: ['tier', 'seats', 'active', 'renewedAt'],
      relations: {
        owner: { picks: ['email'] },
        deals: { picks: ['amount', 'stage'] },
      },
    },
  },
};

const lastValue = (onChange: ReturnType<typeof mock>) =>
  onChange.mock.calls.at(-1)?.[0] as ValueExpression | undefined;

describe('ValueExpressionBuilder', () => {
  test('edits text, number, boolean, and null literals', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(<ValueExpressionBuilder source={source} defaultValue="gold" onChange={onChange} />);

    expect(screen.getByLabelText('Literal value')).toHaveProperty('value', 'gold');
    expect(screen.getByLabelText('Inferred type: String')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Literal value'), { target: { value: 'platinum' } });
    expect(lastValue(onChange)).toBe('platinum');

    fireEvent.change(screen.getByLabelText('Literal type'), { target: { value: 'number' } });
    expect(lastValue(onChange)).toBe(0);
    fireEvent.change(screen.getByLabelText('Literal value'), { target: { value: '42' } });
    expect(lastValue(onChange)).toBe(42);

    fireEvent.change(screen.getByLabelText('Literal type'), { target: { value: 'boolean' } });
    expect(lastValue(onChange)).toBe(true);
    fireEvent.change(screen.getByLabelText('Literal value'), { target: { value: 'false' } });
    expect(lastValue(onChange)).toBe(false);

    fireEvent.change(screen.getByLabelText('Literal type'), { target: { value: 'null' } });
    expect(lastValue(onChange)).toBeNull();
    expect(screen.getByText('null')).toBeTruthy();
  });

  test('keeps a cleared numeric literal editable without dropping out of number mode', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(<ValueExpressionBuilder source={source} defaultValue={10} onChange={onChange} />);

    const input = screen.getByLabelText('Literal value');
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveProperty('value', '');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input).toHaveProperty('value', '10');
  });

  test('stamps expectedKind on coerced date and numeric literals and preserves loaded values', () => {
    const onDateChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        expectedKind="DateTime"
        defaultValue={{ value: '2027-01-15T10:30:00.000Z', coerceType: 'DateTime' }}
        onChange={onDateChange}
      />,
    );

    const dateInput = screen.getByLabelText('Literal value');
    expect(dateInput.getAttribute('type')).toBe('date');
    expect(dateInput).toHaveProperty('value', '2027-01-15');
    fireEvent.change(dateInput, { target: { value: '2027-02-20' } });
    expect(lastValue(onDateChange)).toEqual({ value: '2027-02-20', coerceType: 'DateTime' });

    cleanup();
    const onDateObjectChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        expectedKind="DateTime"
        defaultValue={new Date('2027-03-10T00:00:00.000Z')}
        onChange={onDateObjectChange}
      />,
    );
    expect(screen.getByLabelText('Literal value')).toHaveProperty('value', '2027-03-10');

    cleanup();
    render(<ValueExpressionBuilder source={source} expectedKind="DateTime" defaultValue={true} />);
    expect(screen.getByText('true')).toBeTruthy();

    cleanup();
    const onIntChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        expectedKind="Int"
        defaultValue=""
        onChange={onIntChange}
      />,
    );
    const numberInput = screen.getByLabelText('Literal value');
    expect(numberInput.getAttribute('type')).toBe('number');
    fireEvent.change(numberInput, { target: { value: '25' } });
    expect(lastValue(onIntChange)).toEqual({ value: '25', coerceType: 'Int' });
  });

  test('renders loaded DateExpr and JSON object literals read-only without rewriting them', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        defaultValue={{ this: 'month' } as ValueExpression}
        onChange={onChange}
      />,
    );

    expect(screen.getByText('{"this":"month"}')).toBeTruthy();
    expect(screen.getByLabelText('Value shape')).toHaveProperty('value', 'date');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('switches between source path and binding and respects bindings=false', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        defaultValue={{ path: 'owner.email' }}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText('Source mode')).toHaveProperty('value', 'path');
    fireEvent.change(screen.getByLabelText('Source mode'), { target: { value: 'bind' } });
    expect(lastValue(onChange)).toEqual({ bind: '' });
    fireEvent.change(screen.getByLabelText('Binding'), { target: { value: 'actorEmail' } });
    expect(lastValue(onChange)).toEqual({ bind: 'actorEmail' });

    cleanup();
    render(
      <ValueExpressionBuilder source={source} bindings={false} defaultValue={{ path: 'seats' }} />,
    );
    expect(screen.queryByLabelText('Source mode')).toBeNull();

    cleanup();
    const onSwitch = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        bindings={false}
        defaultValue={{ bind: 'actor' }}
        onChange={onSwitch}
      />,
    );
    const modeSelect = screen.getByLabelText('Source mode');
    expect(modeSelect).toHaveProperty('value', 'bind');
    fireEvent.change(modeSelect, { target: { value: 'path' } });
    expect(lastValue(onSwitch)).toEqual({ path: '' });
  });

  test('edits an aggregate expression mode, column, element condition, and window', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        defaultValue={{
          field: 'deals',
          aggregate: { mode: 'sum', field: 'amount' },
          orderBy: [{ field: 'amount', dir: 'desc' }],
          take: 3,
        }}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText('Aggregate mode')).toHaveProperty('value', 'sum');
    expect(screen.getByLabelText('Aggregate field')).toHaveProperty('value', 'amount');
    expect(screen.getByLabelText('Take')).toHaveProperty('value', '3');
    expect(
      screen
        .getByLabelText('Aggregate mode')
        .closest('[data-slot="value-aggregate"]')
        ?.getAttribute('aria-invalid'),
    ).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: '+ Rule' }));
    expect(lastValue(onChange)).not.toHaveProperty('operator');
    expect(lastValue(onChange)).not.toHaveProperty('value');

    fireEvent.change(screen.getByLabelText('Aggregate field'), { target: { value: 'stage' } });
    expect(lastValue(onChange)).toMatchObject({
      field: 'deals',
      aggregate: { mode: 'count', field: 'stage' },
    });

    fireEvent.change(screen.getByLabelText('Aggregate field'), { target: { value: '' } });
    expect(lastValue(onChange)).toMatchObject({
      field: 'deals',
      aggregate: { mode: 'count' },
    });
    expect(lastValue(onChange)).not.toHaveProperty('aggregate.field');
  });

  test('adds and removes otherwise branch on if/then expressions', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder
        source={source}
        defaultValue={{
          if: { all: [{ field: 'seats', operator: 'greaterThan', value: 10 }] },
          then: 'enterprise',
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ Otherwise' }));
    expect(lastValue(onChange)).toMatchObject({ then: 'enterprise', else: '' });

    fireEvent.click(screen.getByRole('button', { name: 'Remove otherwise' }));
    expect(lastValue(onChange)).not.toHaveProperty('else');
  });

  test('adds, removes, and toggles distinct on list expressions', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(
      <ValueExpressionBuilder source={source} defaultValue={['a', 'b']} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ Item' }));
    expect(lastValue(onChange)).toEqual(['a', 'b', '']);

    fireEvent.click(screen.getAllByRole('button', { name: 'Remove value' })[0] as HTMLElement);
    expect(lastValue(onChange)).toEqual(['b', '']);

    fireEvent.click(screen.getByLabelText('Distinct'));
    expect(lastValue(onChange)).toEqual({ list: ['b', ''], distinct: true });
  });

  test('shows inferred type rejection and lens issues', () => {
    render(
      <ValueExpressionBuilder
        source={source}
        defaultValue={{ path: 'seats' }}
        acceptsType={(type) => type.kind === 'String'}
      />,
    );

    expect(screen.getByLabelText('Incompatible type: Int?')).toBeTruthy();

    cleanup();
    render(<ValueExpressionBuilder source={source} defaultValue={{ path: 'owner.nope' }} />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  test('switches value shape from literal to source and list', () => {
    const onChange = mock((_value: ValueExpression) => {});
    render(<ValueExpressionBuilder source={source} defaultValue="hello" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Value shape'), { target: { value: 'source' } });
    expect(lastValue(onChange)).toEqual({ path: '' });

    fireEvent.change(screen.getByLabelText('Value shape'), { target: { value: 'list' } });
    expect(lastValue(onChange)).toEqual([]);
  });

  test('marks container inert when disabled', () => {
    const { container } = render(<ValueExpressionBuilder source={source} disabled />);
    const root = container.querySelector('[data-slot="value-expression-builder"]');
    expect(root?.getAttribute('aria-disabled')).toBe('true');
    expect(root?.hasAttribute('inert')).toBe(true);
  });
});
