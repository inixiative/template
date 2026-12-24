import { describe, expect, test } from 'bun:test';
import { castArray } from '@template/shared/utils/castArray';

describe('castArray', () => {
  test('returns arrays as-is and wraps non-arrays', () => {
    const arr = [1, 2];
    expect(castArray(arr)).toBe(arr);
    expect(castArray('x')).toEqual(['x']);
    expect(castArray(undefined)).toEqual([undefined]);
  });
});
