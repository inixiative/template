/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { SourceValues } from '@inixiative/rules-builder';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { AWARD_SOURCE_VALUES } from '@template/ui/test/rules/awardSourceValues';
import { AWARDS_DECORATION } from '@template/ui/test/rules/awardsDecoration';
import { COMPLETED_TASKS_DECORATION } from '@template/ui/test/rules/completedTasksDecoration';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

afterEach(cleanup);

const GOLD_STAR_RULE = (extra: Record<string, unknown>[] = []) =>
  ({
    all: [
      {
        field: 'awards',
        arrayOperator: 'any',
        condition: {
          all: [{ field: 'award.title', operator: 'equals', value: 'Gold Star' }, ...extra],
        },
      },
    ],
  }) as RuleBuilderValue;

describe('collapsible rows', () => {
  test('a complete leaf collapses to a summary with the value label, not the stored code', () => {
    const regionValues: SourceValues[] = [
      {
        path: 'Member',
        mapName: 'demo',
        model: 'Member',
        field: 'region',
        options: [{ value: 'gov', label: 'Government' }],
      },
    ];
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={regionValues}
        defaultValue={{ field: 'region', operator: 'equals', value: 'gov' } as RuleBuilderValue}
        operatorLabels={{ equals: 'is' }}
        collapsible
      />,
    );
    expect(screen.getByText('region is Government')).toBeTruthy();
    expect(screen.queryByText('gov')).toBeNull();
    expect(screen.queryByLabelText('Operator')).toBeNull();
  });

  test('clicking the summary expands the row back to its controls', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        defaultValue={{ field: 'points', operator: 'greaterThan', value: 100 } as RuleBuilderValue}
        collapsible
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'points greaterThan 100' }));
    expect(screen.getByLabelText('Operator')).toBeTruthy();
    expect(screen.getByDisplayValue('100')).toBeTruthy();
  });

  test('a freshly added blank condition starts expanded', () => {
    render(<RuleBuilder source={MEMBER_RULE_SOURCE} collapsible onChange={mock(() => {})} />);
    fireEvent.click(screen.getByRole('button', { name: /\+ condition/i }));
    expect(screen.getByLabelText('Field')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();
  });

  test('a facet with a chosen selector collapses to "<facet> is <value>"', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        collapsible
        defaultValue={
          {
            field: 'tasks',
            arrayOperator: 'any',
            condition: {
              all: [
                { field: 'completed', operator: 'equals', value: true },
                { field: 'name', operator: 'equals', value: 'Task A' },
              ],
            },
          } as unknown as RuleBuilderValue
        }
      />,
    );
    expect(screen.queryByLabelText('Task')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Completed tasks is Task A' }));
    expect(screen.getByLabelText('Task')).toBeTruthy();
  });

  test("clicking a collapsed facet's summary text expands it", () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={GOLD_STAR_RULE()}
        collapsible
      />,
    );
    expect(screen.queryByLabelText('Award')).toBeNull();
    fireEvent.click(screen.getByText('Awards is Gold Star'));
    expect(screen.getByLabelText('Award')).toBeTruthy();
  });

  test("a facet with no answer conditions offers '+ Condition' instead of '0 conditions'", () => {
    const { container } = render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={GOLD_STAR_RULE()}
        collapsible
        onChange={mock(() => {})}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Awards is Gold Star' }));
    expect(screen.queryByText('0 conditions')).toBeNull();
    const facet = container.querySelector('[data-slot="rule-facet"]') as HTMLElement;
    const addButtons = within(facet).getAllByRole('button', { name: /\+ condition/i });
    expect(addButtons).toHaveLength(1);
    fireEvent.click(addButtons[0] as HTMLElement);
    expect(screen.getByLabelText('Operator')).toBeTruthy();
  });

  test("a collapsed facet's summary counts the rows it hides", () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={GOLD_STAR_RULE([
          { field: 'earnedAt', operator: 'equals', value: '2026-01-01' },
          { field: 'earnedAt', operator: 'equals', value: '2026-02-01' },
        ])}
        collapsible
      />,
    );
    expect(screen.getByText('Awards is Gold Star (2 conditions)')).toBeTruthy();
  });

  test('a non-collapsible render shows live controls directly', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        defaultValue={
          {
            all: [
              { field: 'points', operator: 'greaterThan', value: 100 },
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: true },
                    { field: 'name', operator: 'equals', value: 'Task A' },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('Operator')).toBeTruthy();
    expect(screen.getByDisplayValue('100')).toBeTruthy();
    expect(screen.getByLabelText('Task')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();
    expect(screen.getByLabelText('Match')).toBeTruthy();
    expect(screen.getByText('completed equals true')).toBeTruthy();
  });
});
