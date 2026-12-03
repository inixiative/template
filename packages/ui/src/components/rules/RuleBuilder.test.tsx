/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { RuleBuilderSource } from '@inixiative/rules-builder';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { lastEmittedRule } from '@template/ui/test/rules/lastEmittedRule';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { REGION_SOURCE_VALUES } from '@template/ui/test/rules/regionSourceValues';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

afterEach(cleanup);

const onChangeMock = () => mock((_value: RuleBuilderValue) => {});

describe('RuleBuilder', () => {
  test('renders field, sourced, list and narrowing controls', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={REGION_SOURCE_VALUES}
        onChange={onChangeMock()}
        narrowing="members who finished setup"
        defaultValue={
          {
            all: [
              { field: 'email', operator: 'endsWith', value: '@acme.com' },
              { field: 'points', operator: 'greaterThan', value: 100 },
              { field: 'region', operator: 'equals', value: 'EMEA' },
              { field: 'accountId', operator: 'equals', value: '9007199254740993' },
              {
                field: 'tasks',
                arrayOperator: 'atLeast',
                count: 2,
                condition: { field: 'completed', operator: 'equals', value: true },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );

    expect(screen.getByText('Authoring within:')).toBeTruthy();
    expect(screen.getByText('members who finished setup')).toBeTruthy();
    expect(screen.getAllByLabelText('Field')).toHaveLength(6);
    expect(screen.getAllByLabelText('Operator')).toHaveLength(5);
    expect(screen.getByLabelText('Match')).toBeTruthy();
    expect(screen.getByLabelText('Count')).toHaveProperty('value', '2');
    expect(screen.getByDisplayValue('@acme.com')).toBeTruthy();
    expect(screen.getByDisplayValue('100').getAttribute('type')).toBe('number');
    expect(screen.getByDisplayValue('9007199254740993').getAttribute('type')).toBe('text');
  });

  test('reads a source narrowed per path, with no relation turned on wholesale', () => {
    const narrowed: RuleBuilderSource = {
      mapName: MEMBER_RULE_SOURCE.mapName,
      model: MEMBER_RULE_SOURCE.model,
      maps: MEMBER_RULE_SOURCE.maps,
      narrowing: {
        root: {
          picks: ['email', 'points', 'region', 'accountId'],
          relations: { tasks: { picks: ['completed', 'name', 'createdAt', 'points'] } },
        },
      },
    };
    render(
      <RuleBuilder
        source={narrowed}
        sourceValues={REGION_SOURCE_VALUES}
        defaultValue={
          {
            all: [
              { field: 'region', operator: 'equals', value: 'EMEA' },
              {
                field: 'tasks',
                arrayOperator: 'atLeast',
                count: 2,
                condition: { field: 'completed', operator: 'equals', value: true },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );

    expect(screen.getAllByLabelText('Field')).toHaveLength(3);
    expect(screen.getByLabelText('Count')).toHaveProperty('value', '2');
  });

  test('shows a stored boolean string and a day as stored', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChangeMock()}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: 'false' },
                    { field: 'createdAt', operator: 'equals', value: '2026-06-16' },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );

    const values = screen.getAllByLabelText('Value') as HTMLInputElement[];
    expect(values.map((input) => input.value)).toEqual(['false', '2026-06-16']);
  });

  test('disabled makes the builder inert, and enabled leaves it interactive', () => {
    const defaultValue = { all: [{ field: 'email', operator: 'isEmpty' }] } as RuleBuilderValue;
    const { container, rerender } = render(
      <RuleBuilder source={MEMBER_RULE_SOURCE} defaultValue={defaultValue} disabled />,
    );
    const root = container.querySelector('[data-slot="rule-builder"]') as HTMLElement;
    expect(root.hasAttribute('inert')).toBe(true);
    expect(root.getAttribute('aria-disabled')).toBe('true');

    rerender(<RuleBuilder source={MEMBER_RULE_SOURCE} defaultValue={defaultValue} />);
    expect(root.hasAttribute('inert')).toBe(false);
    expect(root.hasAttribute('aria-disabled')).toBe(false);
  });

  test('renders no value editor for an operator with no operand', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={{ all: [{ field: 'email', operator: 'isEmpty' }] } as RuleBuilderValue}
      />,
    );
    expect(screen.getByLabelText('Operator')).toBeTruthy();
    expect(screen.queryByLabelText('Value')).toBeNull();
  });

  test('renders two bounds for a range operator and emits a two-item list', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          { all: [{ field: 'points', operator: 'between', value: [10, 20] }] } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('From')).toHaveProperty('value', '10');
    expect(screen.getByLabelText('To')).toHaveProperty('value', '20');

    fireEvent.change(screen.getByLabelText('To'), { target: { value: '35' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toEqual([10, 35]);
  });

  test('renders two bounds for notBetween as well', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [{ field: 'points', operator: 'notBetween', value: [10, 20] }],
          } as RuleBuilderValue
        }
      />,
    );
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '5' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toEqual([5, 20]);
  });

  test('targets drop operators the compile target cannot run', () => {
    const defaultValue = {
      all: [{ field: 'email', operator: 'equals', value: 'x' }],
    } as RuleBuilderValue;
    const operatorValues = () =>
      within(screen.getByLabelText('Operator'))
        .getAllByRole('option')
        .map((option) => (option as HTMLOptionElement).value);

    const view = render(<RuleBuilder source={MEMBER_RULE_SOURCE} defaultValue={defaultValue} />);
    expect(operatorValues()).toContain('matches');
    view.unmount();

    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={defaultValue}
        targets={['toPrisma']}
      />,
    );
    expect(operatorValues()).toContain('equals');
    expect(operatorValues()).not.toContain('matches');
    expect(operatorValues()).not.toContain('notMatches');
  });

  test('coerces number edits and keeps big integers as strings', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        onChange={onChange}
        defaultValue={
          {
            all: [
              { field: 'points', operator: 'greaterThan', value: 100 },
              { field: 'accountId', operator: 'equals', value: '9007199254740993' },
              {
                field: 'tasks',
                arrayOperator: 'atLeast',
                count: 2,
                condition: { field: 'completed', operator: 'equals', value: true },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );

    fireEvent.change(screen.getByDisplayValue('100'), { target: { value: '' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.value).toBeUndefined();

    fireEvent.change(screen.getByDisplayValue('9007199254740993'), {
      target: { value: '900719925474099312345' },
    });
    expect(lastEmittedRule(onChange)?.all?.[1]?.value).toBe('900719925474099312345');

    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '' } });
    expect(lastEmittedRule(onChange)?.all?.[2]?.count).toBeUndefined();
  });

  test('renders boolean literal rules', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={{ all: [true] } as RuleBuilderValue}
      />,
    );
    expect((screen.getByLabelText('Value') as HTMLSelectElement).value).toBe('true');
  });
});

describe('RuleBuilder paths behind a to-one relation', () => {
  const contextSource: RuleBuilderSource = {
    mapName: 'signupContext',
    model: 'SignupRuleContext',
    maps: {
      signupContext: {
        enums: {},
        models: {
          SignupRuleContext: {
            fields: {
              email: { kind: 'scalar', type: 'String' },
              sso: {
                kind: 'object',
                type: 'SignupSsoAttributes',
                isList: false,
                relationName: 'SignupSso',
                fromFields: [],
                toFields: [],
              },
            },
          },
          SignupSsoAttributes: { fields: { employeeId: { kind: 'scalar', type: 'String' } } },
        },
      },
    },
    narrowing: { root: { relations: { sso: {} } } },
  };
  const savedRule = { field: 'sso.employeeId', operator: 'isEmpty' } as unknown as RuleBuilderValue;
  const sentence = { before: 'When the applicant matches', after: 'of:' };
  const decorationWith = (facets: unknown[]) =>
    ({
      labels: { models: { SignupRuleContext: { label: 'Applicant' } }, fields: {} },
      facets,
    }) as never;

  test('renders a blank field control with no facet, and the labelled card with one', () => {
    const bare = render(
      <RuleBuilder
        source={contextSource}
        decoration={decorationWith([])}
        targets={['check']}
        sentence={sentence}
        defaultValue={savedRule}
      />,
    );
    expect(bare.container.textContent).toContain('Select condition');
    expect(bare.container.textContent).not.toContain('Employee ID');
    bare.unmount();

    const faceted = render(
      <RuleBuilder
        source={contextSource}
        decoration={decorationWith([
          { path: 'sso.employeeId', kind: 'String', label: 'Employee ID' },
        ])}
        targets={['check']}
        sentence={sentence}
        defaultValue={savedRule}
      />,
    );
    expect(faceted.container.textContent).toContain('Employee ID');
  });

  test('never rewrites the saved tree when only the source object identity changes', () => {
    const emissions: RuleBuilderValue[] = [];
    const view = render(
      <RuleBuilder
        source={contextSource}
        decoration={decorationWith([])}
        targets={['check']}
        sentence={sentence}
        defaultValue={savedRule}
        onChange={(value) => emissions.push(value)}
      />,
    );
    view.rerender(
      <RuleBuilder
        source={structuredClone(contextSource)}
        decoration={decorationWith([])}
        targets={['check']}
        sentence={sentence}
        defaultValue={savedRule}
        onChange={(value) => emissions.push(value)}
      />,
    );
    for (const emitted of emissions) {
      const json = JSON.stringify(emitted);
      expect(json).toContain('"field":"sso.employeeId"');
      expect(json).toContain('"operator":"isEmpty"');
    }
  });
});
