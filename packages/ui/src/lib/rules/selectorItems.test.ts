/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import {
  type ArrayNode,
  type Decoration,
  facetId,
  type SourceValues,
} from '@inixiative/rules-builder';
import type { SelectorSpec } from '@template/ui/lib/rules/SelectorSpec';
import { selectorItems } from '@template/ui/lib/rules/selectorItems';

describe('selectorItems', () => {
  const node = { field: { value: 'surveyAnswers' }, hoist: undefined } as unknown as ArrayNode;
  const selector = {
    field: 'surveyQuestion.question',
    label: 'Question',
    anyLabel: 'Any question',
  } as SelectorSpec;
  const dedicated: SourceValues = {
    path: 'Member.surveyAnswers.surveyQuestion',
    mapName: 'demo',
    model: 'SurveyQuestion',
    field: 'question',
    options: [
      { value: 'accept-terms', label: 'Do you accept?' },
      { value: 'Free-text question', label: 'Free-text question' },
    ],
  };
  const groupedAnswers = {
    path: 'Member.surveyAnswers',
    mapName: 'demo',
    model: 'SurveyAnswer',
    field: 'answer',
    groupBy: ['surveyQuestion.question'],
    options: [{ value: 'Yes', groups: ['accept-terms'] }],
  } as unknown as SourceValues;

  test('a dedicated selector source beats a group axis: full list, curated labels', () => {
    expect(
      selectorItems([groupedAnswers, dedicated], undefined, node, selector, undefined),
    ).toEqual([
      { value: 'accept-terms', label: 'Do you accept?' },
      { value: 'Free-text question', label: 'Free-text question' },
    ]);
  });

  test('derives the menu from the axis when no dedicated source exists', () => {
    expect(selectorItems([groupedAnswers], undefined, node, selector, undefined)).toEqual([
      { value: 'accept-terms', label: 'accept-terms' },
    ]);
  });
});

describe('selectorItems on a data-source card', () => {
  const selector = {
    field: 'fieldMapping.id',
    label: 'Field',
    anyLabel: 'Any field',
  } as SelectorSpec;
  const cardFor = (dataSourceId: string) => ({
    path: 'attributes.value',
    where: { field: 'fieldMapping.dataSource.id', operator: 'equals', value: dataSourceId },
    selectors: [selector],
  });
  const calls = cardFor('source-calls');
  const events = cardFor('source-events');
  const decoration = { facets: [calls, events] } as unknown as Decoration;
  const nodeOn = (card?: ReturnType<typeof cardFor>) =>
    ({
      field: { value: 'attributes' },
      hoist: card ? { id: facetId(card as never) } : undefined,
    }) as unknown as ArrayNode;
  const mappings = {
    path: 'Member.attributes.fieldMapping',
    mapName: 'demo',
    model: 'FieldMapping',
    field: 'id',
    groupBy: ['dataSource.label', 'dataSource.id'],
    options: [
      { value: 'map-talk-time', label: 'Talk time', groups: ['Calls', 'source-calls'] },
      { value: 'map-region', label: 'Region', groups: ['Sales', 'source-sales'] },
    ],
  } as unknown as SourceValues;

  test("lists only the card's own source's fields", () => {
    expect(
      selectorItems([mappings], undefined, nodeOn(calls), selector, decoration).map((o) => o.value),
    ).toEqual(['map-talk-time']);
  });

  test('lists nothing for a source with no mapped fields', () => {
    expect(selectorItems([mappings], undefined, nodeOn(events), selector, decoration)).toEqual([]);
  });

  test("lists every source's fields on a card with no source filter", () => {
    expect(
      selectorItems([mappings], undefined, nodeOn(), selector, decoration).map((o) => o.value),
    ).toEqual(['map-talk-time', 'map-region']);
  });
});
