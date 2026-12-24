import { describe, expect, it } from 'bun:test';
import { undefinedIfEmpty } from '@template/shared/utils/undefinedIfEmpty';

describe('undefinedIfEmpty', () => {
  it('keeps an object that has keys, even when their values are undefined', () => {
    const value = { search: undefined };
    expect(undefinedIfEmpty(value)).toBe(value);
  });

  it('gives undefined for an empty or missing object', () => {
    expect(undefinedIfEmpty({})).toBeUndefined();
    expect(undefinedIfEmpty(null)).toBeUndefined();
    expect(undefinedIfEmpty(undefined)).toBeUndefined();
  });
});
