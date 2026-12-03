/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { isLeafComplete } from '@template/ui/lib/rules/isLeafComplete';

const leaf = (current: unknown) =>
  ({
    leafKind: 'field',
    field: { value: 'points' },
    operator: { value: 'between' },
    value: { current },
  }) as unknown as Parameters<typeof isLeafComplete>[0];

describe('isLeafComplete', () => {
  test('a half-filled range is incomplete', () => {
    expect(isLeafComplete(leaf([10, null]))).toBe(false);
    expect(isLeafComplete(leaf([null, 10]))).toBe(false);
    expect(isLeafComplete(leaf([10, undefined]))).toBe(false);
    expect(isLeafComplete(leaf([10, '']))).toBe(false);
  });

  test('a filled range is complete', () => {
    expect(isLeafComplete(leaf([10, 20]))).toBe(true);
  });

  test('an empty list is incomplete and a zero scalar counts', () => {
    expect(isLeafComplete(leaf([]))).toBe(false);
    expect(isLeafComplete(leaf(0))).toBe(true);
  });
});
