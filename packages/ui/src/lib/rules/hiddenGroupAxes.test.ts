/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { hiddenGroupAxes } from '@template/ui/lib/rules/hiddenGroupAxes';
import { leafHiddenGroupAxes } from '@template/ui/lib/rules/leafHiddenGroupAxes';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import { sectionedOptions } from '@template/ui/lib/rules/sectionedOptions';

const scope = {
  source: {
    mapName: 'demo',
    model: 'Member',
    maps: {
      demo: {
        models: {
          MemberAttribute: {
            fields: {
              value: {
                kind: 'scalar',
                type: 'String',
                groupBy: [
                  'fieldMapping.dataSource.label',
                  'fieldMapping.fieldDefinition.label',
                  'fieldMapping.dataSource.id',
                  'fieldMapping.id',
                ],
              },
              fieldMapping: { kind: 'object', type: 'FieldMapping' },
            },
          },
          FieldMapping: {
            fields: {
              id: { kind: 'scalar', type: 'String' },
              dataSource: { kind: 'object', type: 'DataSource' },
              fieldDefinition: { kind: 'object', type: 'FieldDefinition' },
            },
          },
          DataSource: {
            fields: {
              id: { kind: 'scalar', type: 'String' },
              label: { kind: 'scalar', type: 'String' },
            },
          },
          FieldDefinition: { fields: { label: { kind: 'scalar', type: 'String' } } },
        },
      },
    },
  },
  elementModel: 'MemberAttribute',
  decoration: {
    facets: [],
    labels: { fields: { 'DataSource.id': { hidden: true }, 'FieldMapping.id': { hidden: true } } },
  },
} as unknown as RuleBuilderScope;

describe('hiddenGroupAxes', () => {
  test('names the axes whose owning field the decoration hides', () => {
    expect([
      ...hiddenGroupAxes(scope, 'FieldMapping', ['dataSource.label', 'dataSource.id']),
    ]).toEqual([1]);
  });

  test("reads a leaf's axes off its field", () => {
    expect([...leafHiddenGroupAxes(scope, 'value')]).toEqual([2, 3]);
  });

  test('leaves hidden axes out of the section heading', () => {
    const options = [
      { label: 'West', groups: ['Sales', 'Region', 'source-sales', 'map-region'] },
      { label: 'Talk time high', groups: ['Calls', 'Talk time', 'source-calls', 'map-talk-time'] },
    ];
    expect(sectionedOptions(options, new Set([2, 3])).map((option) => option.group)).toEqual([
      'Calls › Talk time',
      'Sales › Region',
    ]);
  });
});
