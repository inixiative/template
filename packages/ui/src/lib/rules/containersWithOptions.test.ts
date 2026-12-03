/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { containersWithOptions } from '@template/ui/lib/rules/containersWithOptions';
import { facetGroupsOfDecoration } from '@template/ui/lib/rules/facetGroupsOfDecoration';

const groups = facetGroupsOfDecoration(
  {
    facets: [
      { path: 'recipient', label: 'Recipient' },
      { path: 'sender', label: 'Sender' },
    ],
  } as unknown as Decoration,
  'This email',
);

describe('containersWithOptions', () => {
  test('offers a container only where the node has one of its fields', () => {
    expect(
      containersWithOptions(groups, [{ value: 'recipient' }, { value: 'sender' }]).map(
        (container) => container.label,
      ),
    ).toEqual(['Recipient', 'Sender']);
  });

  test('offers nothing inside a scope whose fields belong to no container', () => {
    expect(containersWithOptions(groups, [{ value: 'firstName' }, { value: 'email' }])).toEqual([]);
  });
});
