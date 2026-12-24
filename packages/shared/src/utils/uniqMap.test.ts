import { describe, expect, it } from 'bun:test';
import { uniqMap } from '@template/shared/utils/uniqMap';

describe('uniqMap', () => {
  it('gives each distinct value once, in first-seen order', () => {
    expect(uniqMap([{ id: 'b' }, { id: 'a' }, { id: 'b' }], (item) => item.id)).toEqual(['b', 'a']);
  });
});
