/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { relabelElementFields } from '@template/ui/lib/rules/relabelElementFields';

const decoration = {
  facets: [],
  labels: {
    fields: {
      'MemberAttribute.value': { label: 'Value' },
      'MemberAttribute.fieldMappingId': { label: 'Field mapping', hidden: true },
    },
  },
} as unknown as Decoration;
const options = [
  { value: 'value', label: 'value' },
  { value: 'fieldMappingId', label: 'fieldMappingId' },
  { value: 'sourceUpdatedAt', label: 'sourceUpdatedAt' },
];

describe('relabelElementFields', () => {
  test('relabels through the model and field and carries the hidden flag', () => {
    const relabeled = relabelElementFields(options, decoration, 'MemberAttribute');
    expect(relabeled.map((option) => option.label)).toEqual([
      'Value',
      'Field mapping',
      'sourceUpdatedAt',
    ]);
    expect(relabeled.map((option) => option.hidden)).toEqual([undefined, true, undefined]);
  });

  test('leaves options untouched outside an element scope', () => {
    expect(relabelElementFields(options, decoration, undefined)).toEqual(options);
  });

  test('never copies a declared icon onto the option', () => {
    const withIcons = {
      facets: [],
      labels: { fields: { 'MemberAttribute.value': { label: 'Value', icon: 'lucide:tag' } } },
    } as unknown as Decoration;
    const relabeled = relabelElementFields(options, withIcons, 'MemberAttribute');
    expect(relabeled.map((option) => option.icon)).toEqual([undefined, undefined, undefined]);
  });
});
