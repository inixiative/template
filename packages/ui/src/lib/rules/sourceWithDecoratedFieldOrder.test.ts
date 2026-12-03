/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { sourceWithDecoratedFieldOrder } from '@template/ui/lib/rules/sourceWithDecoratedFieldOrder';

type SourceShape = {
  maps: Record<string, { models: Record<string, { fields: Record<string, unknown> }> }>;
};

const source = {
  mapName: 'db',
  model: 'Member',
  maps: {
    db: {
      models: {
        MemberAttribute: {
          fields: {
            fieldMappingId: { kind: 'scalar', type: 'String' },
            sourceUpdatedAt: { kind: 'scalar', type: 'DateTime' },
            value: { kind: 'scalar', type: 'String' },
          },
        },
        Member: { fields: { email: { kind: 'scalar', type: 'String' } } },
      },
    },
  },
} as unknown as RuleBuilderSource;
const decoration = {
  facets: [],
  labels: {
    fields: {
      'MemberAttribute.value': { label: 'Value', order: 1 },
      'MemberAttribute.sourceUpdatedAt': { label: 'Last updated', order: 2 },
      'MemberAttribute.fieldMappingId': { label: 'Field mapping', hidden: true },
    },
  },
} as unknown as Decoration;

describe('sourceWithDecoratedFieldOrder', () => {
  test('puts ordered fields first and hidden fields last', () => {
    const ordered = sourceWithDecoratedFieldOrder(source, decoration) as unknown as SourceShape;
    const original = source as unknown as SourceShape;
    expect(Object.keys(ordered.maps.db?.models.MemberAttribute?.fields ?? {})).toEqual([
      'value',
      'sourceUpdatedAt',
      'fieldMappingId',
    ]);
    expect(ordered.maps.db?.models.Member).toBe(original.maps.db?.models.Member);
  });

  test('returns the source untouched when nothing declares order or hidden', () => {
    expect(sourceWithDecoratedFieldOrder(source, { facets: [] } as unknown as Decoration)).toBe(
      source,
    );
  });
});
