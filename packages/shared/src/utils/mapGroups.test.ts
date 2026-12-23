import { describe, expect, it } from 'bun:test';
import { mapGroups } from '@template/shared/utils/mapGroups';

describe('mapGroups', () => {
  it('makes one result per group, in first-seen order, keeping the type of the key', () => {
    const items = [{ size: 2 }, { size: null }, { size: 2 }];
    expect(
      mapGroups(
        items,
        (item) => item.size,
        (group, size) => [size, group.length],
      ),
    ).toEqual([
      [2, 2],
      [null, 1],
    ]);
  });
});
