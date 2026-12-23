import { describe, expect, test } from 'bun:test';
import { readOwnPath } from '@inixiative/json-rules';
import { setValueAtPath } from '@template/shared/utils/setValueAtPath';

describe('setValueAtPath', () => {
  test('writes dotted, bracket, and quoted paths and throws on prototype segments', () => {
    const obj: Record<string, unknown> = { a: { b: 42 } };
    setValueAtPath(obj, 'nested.url', 'https://example.com');
    expect(readOwnPath(obj, 'nested.url')).toBe('https://example.com');

    setValueAtPath(obj, 'created[0].tag', 'v1');
    expect(obj.created).toEqual([{ tag: 'v1' }]);

    setValueAtPath(obj, 'meta["x.y"]', 'quoted');
    expect(readOwnPath(obj, 'meta["x.y"]')).toBe('quoted');

    expect(() => setValueAtPath(obj, '__proto__.polluted', true)).toThrow(/Unsafe path segment/);
    expect(() => setValueAtPath(obj, 'safe.constructor.x', true)).toThrow(/Unsafe path segment/);
    expect(obj.safe).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
