/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { facetGroupsOfDecoration } from '@template/ui/lib/rules/facetGroupsOfDecoration';

const attributeFacet = (value: string, container?: string) => ({
  path: 'attributes.value',
  where: { field: 'fieldLabel', operator: 'equals', value },
  label: value,
  container,
});

describe('facetGroupsOfDecoration', () => {
  test('groups facets tagged with the same container into one entry', () => {
    const decoration = {
      facets: [
        attributeFacet('Registration status', 'Events'),
        attributeFacet('Ticket title', 'Events'),
        attributeFacet('Event id', 'Events'),
      ],
    } as unknown as Decoration;
    const groups = facetGroupsOfDecoration(decoration);
    expect(groups.containers).toHaveLength(1);
    expect(groups.containers[0]?.label).toBe('Events');
    expect(new Set([...groups.facetIds].map((id) => groups.containerOf.get(id))).size).toBe(1);
  });

  test('keeps a facet with no container as its own entry', () => {
    const decoration = {
      facets: [{ path: 'attributes.value', where: {}, label: 'Sales', selectors: [] }],
    } as unknown as Decoration;
    const groups = facetGroupsOfDecoration(decoration);
    expect(groups.containers).toHaveLength(1);
    expect(groups.containers[0]?.label).toBe('Sales');
  });

  test('folds container "root" facets into the root bucket', () => {
    const decoration = {
      facets: [
        { path: 'attributes.value', where: {}, label: 'Member', container: 'root' },
        { path: 'awards', where: {}, label: 'Awards', container: 'root' },
      ],
    } as unknown as Decoration;
    const groups = facetGroupsOfDecoration(decoration);
    expect(groups.containers).toHaveLength(0);
    for (const id of groups.facetIds) expect(groups.containerOf.get(id)).toBe('');
  });

  test('keeps two different containers apart', () => {
    const decoration = {
      facets: [
        attributeFacet('Registration status', 'Events'),
        attributeFacet('Lifecycle stage', 'Sales'),
      ],
    } as unknown as Decoration;
    const groups = facetGroupsOfDecoration(decoration);
    expect(groups.containers.map((container) => container.label).sort()).toEqual([
      'Events',
      'Sales',
    ]);
  });
});
