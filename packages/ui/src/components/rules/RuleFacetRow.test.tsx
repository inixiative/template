/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import {
  type Decoration,
  type RuleBuilderSource,
  type SourceValues,
  withAllRelations,
} from '@inixiative/rules-builder';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { AWARD_SOURCE_VALUES } from '@template/ui/test/rules/awardSourceValues';
import { AWARDS_DECORATION } from '@template/ui/test/rules/awardsDecoration';
import { COMPLETED_TASKS_DECORATION } from '@template/ui/test/rules/completedTasksDecoration';
import { lastEmittedRule } from '@template/ui/test/rules/lastEmittedRule';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { pickSearchableOption } from '@template/ui/test/rules/pickSearchableOption';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

afterEach(cleanup);

const onChangeMock = () => mock((_value: RuleBuilderValue) => {});

const SURVEY_SOURCE: RuleBuilderSource = withAllRelations({
  mapName: 'demo',
  model: 'Member',
  maps: {
    demo: {
      models: {
        Member: {
          fields: {
            surveyAnswers: {
              kind: 'object',
              type: 'SurveyAnswer',
              isList: true,
              relationName: 'MemberSurveyAnswers',
              fromFields: [],
              toFields: [],
            },
          },
        },
        SurveyAnswer: {
          fields: {
            answer: { kind: 'scalar', type: 'String' },
            surveyQuestion: {
              kind: 'object',
              type: 'SurveyQuestion',
              relationName: 'SurveyAnswerQuestion',
              fromFields: [],
              toFields: [],
            },
          },
        },
        SurveyQuestion: { fields: { question: { kind: 'scalar', type: 'String' } } },
      },
    },
  },
});
const QUESTION_SOURCE_VALUES: SourceValues[] = [
  {
    path: 'Member.surveyAnswers.surveyQuestion',
    mapName: 'demo',
    model: 'SurveyQuestion',
    field: 'question',
    options: [{ value: 'How happy are you?' }, { value: 'Would you recommend us?' }],
  },
];
const SURVEY_DECORATION: Decoration = {
  facets: [
    {
      path: 'surveyAnswers',
      label: 'Survey responses',
      selectors: [
        { field: 'surveyQuestion.question', label: 'Question', anyLabel: 'Any question' },
      ],
    },
  ],
};
const sentence = { before: 'Include members who match', after: 'of these:' };
const answeredRule = {
  all: [
    {
      field: 'surveyAnswers',
      arrayOperator: 'any',
      condition: {
        all: [
          { field: 'surveyQuestion.question', operator: 'equals', value: 'How happy are you?' },
        ],
      },
    },
  ],
} as RuleBuilderValue;

describe('RuleFacetRow quantifier', () => {
  const facetWith = (quantifierLabels?: { any: string; none: string }) =>
    ({
      facets: [
        {
          ...COMPLETED_TASKS_DECORATION.facets[0],
          ...(quantifierLabels ? { quantifierLabels } : {}),
        },
      ],
    }) as Decoration;
  const rule = {
    all: [
      {
        field: 'tasks',
        arrayOperator: 'any',
        condition: { all: [{ field: 'completed', operator: 'equals', value: true }] },
      },
    ],
  } as RuleBuilderValue;

  test('offers the card verbs without expanding it, and switching them negates the rule', () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={facetWith({ any: 'has completed', none: 'has not completed' })}
        defaultValue={rule}
        onChange={onChange}
      />,
    );
    const control = screen.getByLabelText('Include or exclude') as HTMLSelectElement;
    expect(control.selectedOptions[0]?.textContent).toBe('has completed');

    fireEvent.change(control, { target: { value: 'none' } });
    expect(lastEmittedRule(onChange)?.all?.[0]?.arrayOperator).toBe('none');
  });

  test('stays out of the way for a card that declares no verbs', () => {
    render(
      <RuleBuilder source={MEMBER_RULE_SOURCE} decoration={facetWith()} defaultValue={rule} />,
    );
    expect(screen.queryByLabelText('Include or exclude')).toBeNull();
  });
});

describe('RuleFacetRow leads to its own conditions', () => {
  test('picking the question opens the card', async () => {
    render(
      <RuleBuilder
        source={SURVEY_SOURCE}
        sourceValues={QUESTION_SOURCE_VALUES}
        decoration={SURVEY_DECORATION}
        sentence={sentence}
        defaultValue={
          {
            all: [{ field: 'surveyAnswers', arrayOperator: 'any', condition: { all: [] } }],
          } as RuleBuilderValue
        }
        onChange={onChangeMock()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Expand' })).toBeTruthy();

    await pickSearchableOption('Question', 'How happy are you?');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy());
  });

  test("the line's + Condition puts the answer control on the closed card's line", () => {
    render(
      <RuleBuilder
        source={SURVEY_SOURCE}
        sourceValues={QUESTION_SOURCE_VALUES}
        decoration={SURVEY_DECORATION}
        sentence={sentence}
        defaultValue={answeredRule}
        onChange={onChangeMock()}
      />,
    );
    expect(screen.queryByText('0 conditions')).toBeNull();
    expect(screen.queryByLabelText('Operator')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /\+ condition/i }));
    expect(screen.getByLabelText('Operator')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Expand' })).toBeTruthy();
  });

  test('clearing the question back to "Any" leaves the card closed', async () => {
    render(
      <RuleBuilder
        source={SURVEY_SOURCE}
        sourceValues={QUESTION_SOURCE_VALUES}
        decoration={SURVEY_DECORATION}
        sentence={sentence}
        defaultValue={answeredRule}
        onChange={onChangeMock()}
      />,
    );
    await pickSearchableOption('Question', 'Any question');
    expect(screen.getByRole('button', { name: 'Expand' })).toBeTruthy();
  });

  test('the conditions count opens the card like the chevron does', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: true },
                    { field: 'name', operator: 'equals', value: 'Task A' },
                    { field: 'createdAt', operator: 'equals', value: '2026-01-01' },
                    { field: 'createdAt', operator: 'equals', value: '2026-02-01' },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.queryByLabelText('Operator')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2 conditions' }));
    expect(screen.getAllByLabelText('Operator')).toHaveLength(2);
  });
});

describe('RuleFacetRow selectors', () => {
  test('keeps a duplicate selector clause visible instead of silently active', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: true },
                    { field: 'name', operator: 'equals', value: 'Task A' },
                    { field: 'name', operator: 'equals', value: 'Task B' },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByText('1 condition')).toBeTruthy();
  });

  test('a facet with one date-window clause still renders as a facet row', () => {
    const { container } = render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: true },
                    { field: 'createdAt', dateOperator: 'within', value: { this: 'year' } },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(container.querySelector('[data-slot="rule-facet"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="rule-preset"]')).toBeNull();
  });

  test('the collapsible surface hides the facet identity clause and the list operator', () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Completed tasks is Task A' }));
    expect(screen.queryByText(/completed equals/)).toBeNull();
    expect(screen.queryByLabelText('Match')).toBeNull();
    expect(screen.getByLabelText('Task')).toBeTruthy();
  });

  test('a selector offers sourced names through a to-one relation', () => {
    const { container } = render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={
          {
            all: [{ field: 'awards', arrayOperator: 'any', condition: { all: [] } }],
          } as RuleBuilderValue
        }
      />,
    );
    expect(container.querySelector('[data-slot="rule-facet"]')).toBeTruthy();
    expect(screen.getByLabelText('Award').textContent).toContain('Any award');
  });

  test('a saved selector value fills the dropdown and never a text input', () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={
          {
            all: [
              {
                field: 'awards',
                arrayOperator: 'any',
                condition: {
                  all: [{ field: 'award.title', operator: 'equals', value: 'Gold Star' }],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('Award').textContent).toContain('Gold Star');
    const textboxes = screen.queryAllByRole('textbox') as HTMLInputElement[];
    expect(textboxes.filter((input) => input.value === 'Gold Star')).toHaveLength(0);
  });

  test("a value literally named '~any' stays distinct from clearing the selection", async () => {
    const onChange = onChangeMock();
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={[
          {
            ...AWARD_SOURCE_VALUES[0],
            options: [{ value: '~any' }, { value: 'Gold Star' }],
          } as SourceValues,
        ]}
        decoration={AWARDS_DECORATION}
        defaultValue={
          {
            all: [{ field: 'awards', arrayOperator: 'any', condition: { all: [] } }],
          } as RuleBuilderValue
        }
        onChange={onChange}
      />,
    );
    await pickSearchableOption('Award', '~any');
    await waitFor(() =>
      expect(JSON.stringify(lastEmittedRule(onChange))).toContain('"value":"~any"'),
    );
  });

  test("a multi-value selection reads as 'N selected'", () => {
    render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        sourceValues={AWARD_SOURCE_VALUES}
        decoration={AWARDS_DECORATION}
        defaultValue={
          {
            all: [
              {
                field: 'awards',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'award.title', operator: 'in', value: ['Gold Star', 'Top Reviewer'] },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    expect(screen.getByLabelText('Award').textContent).toContain('2 selected');
  });

  test('the ANY toggle keeps the facet identity as a leading clause', () => {
    const onChange = onChangeMock();
    const { container } = render(
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={COMPLETED_TASKS_DECORATION}
        onChange={onChange}
        defaultValue={
          {
            all: [
              {
                field: 'tasks',
                arrayOperator: 'any',
                condition: {
                  all: [
                    { field: 'completed', operator: 'equals', value: true },
                    { field: 'points', operator: 'greaterThan', value: 1 },
                    { field: 'points', operator: 'lessThan', value: 9 },
                  ],
                },
              },
            ],
          } as RuleBuilderValue
        }
      />,
    );
    const facet = container.querySelector('[data-slot="rule-facet"]') as HTMLElement;
    fireEvent.click(within(facet).getByRole('button', { name: 'Expand' }));
    fireEvent.click(within(facet).getByRole('button', { name: 'ANY' }));
    const emitted = JSON.stringify(lastEmittedRule(onChange));
    expect(emitted).toContain('"field":"completed"');
    expect(emitted).toContain('"any":[');
  });
});
