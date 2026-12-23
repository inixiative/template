import { describe, expect, test } from 'bun:test';
import {
  castArray,
  everyValue,
  isEmpty,
  isEqualValue,
  mapEntries,
  readPath,
  someValue,
  writePath,
} from '@template/shared/utils';

describe('shared collection and path utils', () => {
  test('castArray wraps scalars and clones arrays', () => {
    const arr = [1, 2];
    expect(castArray(arr)).toEqual([1, 2]);
    expect(castArray(arr)).not.toBe(arr);
    expect(castArray('x')).toEqual(['x']);
    expect(castArray(undefined)).toEqual([undefined]);
  });

  test('isEmpty matches nullish, empty strings/arrays/maps/sets/objects', () => {
    expect(isEmpty(undefined)).toBe(true);
    expect(isEmpty(null)).toBe(true);
    expect(isEmpty('')).toBe(true);
    expect(isEmpty([])).toBe(true);
    expect(isEmpty({})).toBe(true);
    expect(isEmpty(new Map())).toBe(true);
    expect(isEmpty(new Set())).toBe(true);
    expect(isEmpty({ a: 1 })).toBe(false);
    expect(isEmpty([1])).toBe(false);
    expect(isEmpty('a')).toBe(false);
  });

  test('someValue, everyValue, and mapEntries ignore numeric length properties on plain objects', () => {
    const trap = { length: 0, x: { $field: 'y' } } as Record<string, unknown>;
    expect(someValue(trap, (v) => typeof v === 'object' && v !== null)).toBe(true);
    expect(everyValue(trap, (v) => v !== undefined)).toBe(true);
    expect(everyValue(trap, (v) => typeof v === 'number')).toBe(false);
    expect(mapEntries(trap, (v, k) => `${k}:${typeof v}`)).toEqual(['length:number', 'x:object']);
  });

  test('readPath and writePath handle dotted, bracket, and quoted paths safely without prototype access', () => {
    const obj: Record<string, unknown> = {
      a: { b: 42 },
      list: [{ name: 'first' }],
      meta: { 'x.y': 'quoted' },
    };
    expect(readPath(obj, 'a.b')).toBe(42);
    expect(readPath(obj, 'list[0].name')).toBe('first');
    expect(readPath(obj, 'meta["x.y"]')).toBe('quoted');
    expect(readPath(obj, 'a.missing')).toBeUndefined();
    expect(readPath(obj, '__proto__.polluted')).toBeUndefined();
    expect(readPath(obj, 'constructor')).toBeUndefined();

    writePath(obj, 'nested.url', 'https://example.com');
    expect(readPath(obj, 'nested.url')).toBe('https://example.com');

    writePath(obj, 'created[0].tag', 'v1');
    expect(obj.created).toEqual([{ tag: 'v1' }]);

    writePath(obj, '__proto__.polluted', true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test('isEqualValue handles Decimal-like values and Buffer/Uint8Array', () => {
    const dec = (v: string) => ({
      [Symbol.toStringTag]: 'Decimal',
      v,
      equals: (other: unknown) =>
        typeof other === 'object' && other !== null && (other as { v?: string }).v === v,
    });
    expect(isEqualValue({ price: dec('9.99') }, { price: dec('9.99') })).toBe(true);
    expect(isEqualValue({ price: dec('9.99') }, { price: dec('10.00') })).toBe(false);
    expect(isEqualValue(Buffer.from([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(isEqualValue(Buffer.from([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
  });
});
