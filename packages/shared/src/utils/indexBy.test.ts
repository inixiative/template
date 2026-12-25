import { describe, expect, it } from 'bun:test';
import { indexBy } from '@template/shared/utils/indexBy';

describe('indexBy', () => {
  it('finds each item by its key, the last one winning a shared key', () => {
    const first = { id: 1, name: 'first' };
    const second = { id: 2, name: 'second' };
    const replacement = { id: 1, name: 'replacement' };
    const byId = indexBy([first, second, replacement], (item) => item.id);
    expect(byId.get(1)).toBe(replacement);
    expect(byId.get(2)).toBe(second);
    expect(byId.size).toBe(2);
  });
});
