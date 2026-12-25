import { describe, expect, it } from 'bun:test';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';

describe('recordFromKeys', () => {
  it('gives each key the value made from it', () => {
    expect(recordFromKeys(['one', 'three'], (key) => key.length)).toEqual({ one: 3, three: 5 });
  });

  it('gives an empty record for no keys', () => {
    expect(recordFromKeys([], () => true)).toEqual({});
  });
});
