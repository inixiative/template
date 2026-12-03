/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { lockedConditionSummary } from '@template/ui/lib/rules/lockedConditionSummary';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';

const scope = {
  groups: { containers: [], containerOf: new Map(), facetIds: new Set() },
  rootLabel: '',
  elementModel: 'MemberAttribute',
  operatorLabels: { notIn: 'is not one of', notEquals: 'does not equal' },
  source: {
    mapName: 'demo',
    model: 'Member',
    maps: {
      demo: {
        models: {
          MemberAttribute: {
            fields: {
              fieldMapping: { kind: 'object', type: 'FieldMapping' },
              status: { kind: 'scalar', type: 'String' },
            },
          },
          FieldMapping: { fields: { dataSource: { kind: 'object', type: 'DataSource' } } },
          DataSource: { fields: { label: { kind: 'scalar', type: 'String' } } },
        },
      },
    },
  },
  decoration: { labels: { fields: { 'DataSource.label': { label: 'Source' } } } },
} as unknown as RuleBuilderScope;

describe('lockedConditionSummary', () => {
  test('resolves a dotted field through its owner model and joins list values', () => {
    expect(
      lockedConditionSummary(
        { field: 'fieldMapping.dataSource.label', operator: 'notIn', value: ['Sales', 'Events'] },
        scope,
      ),
    ).toBe('Source is not one of Sales, Events');
  });

  test('an undecorated field keeps its own name; unmapped operators stay raw', () => {
    expect(
      lockedConditionSummary({ field: 'status', operator: 'notEquals', value: 'rejected' }, scope),
    ).toBe('status does not equal rejected');
    expect(
      lockedConditionSummary({ field: 'unknown.hop.path', operator: 'gt', value: 5 }, scope),
    ).toBe('unknown.hop.path gt 5');
  });

  test('shows the label a source gives a value, matched on the clause path under its relation', () => {
    const sourced = {
      ...scope,
      decoration: { labels: { fields: { 'DataSource.id': { label: 'Data source' } } } },
      sourceValues: [
        {
          path: 'Member.attributes.fieldMapping.dataSource',
          mapName: 'demo',
          model: 'DataSource',
          field: 'id',
          options: [{ value: 'source-1', label: 'Calls' }],
        },
        {
          path: 'Member.deals.fieldMapping.dataSource',
          mapName: 'demo',
          model: 'DataSource',
          field: 'id',
          options: [{ value: 'source-1', label: 'Wrong relation' }],
        },
      ],
    } as unknown as RuleBuilderScope;
    const clause = { field: 'fieldMapping.dataSource.id', operator: 'equals', value: 'source-1' };
    expect(lockedConditionSummary(clause, sourced, 'attributes')).toBe('Data source equals Calls');
    expect(lockedConditionSummary({ ...clause, value: 'source-gone' }, sourced, 'attributes')).toBe(
      'Data source equals source-gone',
    );
  });
});
