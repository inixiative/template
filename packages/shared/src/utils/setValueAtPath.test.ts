import { describe, expect, test } from 'bun:test';
import { readOwnPath } from '@inixiative/json-rules';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';
import { setValueAtPath } from '@template/shared/utils/setValueAtPath';

describe('hasUnsafePathSegment', () => {
  test('detects unsafe path segments across dotted, bracket, quoted, and root paths', () => {
    expect(hasUnsafePathSegment('constructor')).toBe(true);
    expect(hasUnsafePathSegment('data.a[__proto__].x')).toBe(true);
    expect(hasUnsafePathSegment('data.x["constructor"]')).toBe(true);
    expect(hasUnsafePathSegment('data.safe.path')).toBe(false);
  });
});

describe('setValueAtPath', () => {
  test('writes dotted and quoted paths and throws on empty or unsafe path segments', () => {
    const obj: Record<string, unknown> = { a: { b: 42 } };
    setValueAtPath(obj, 'nested.url', 'https://example.com');
    expect(readOwnPath(obj, 'nested.url')).toBe('https://example.com');

    setValueAtPath(obj, 'meta["x.y"]', 'quoted');
    expect(readOwnPath(obj, 'meta["x.y"]')).toBe('quoted');

    expect(() => setValueAtPath(obj, '', true)).toThrow(/Empty path/);
    expect(() => setValueAtPath(obj, '__proto__.polluted', true)).toThrow(/Unsafe path segment/);
    expect(() => setValueAtPath(obj, 'safe.constructor.x', true)).toThrow(/Unsafe path segment/);
    expect(() => setValueAtPath(obj, 'safe["__proto__"].x', true)).toThrow(/Unsafe path segment/);
    expect(obj.safe).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
