import { describe, expect, test } from 'bun:test';
import { isEqualValue } from '@template/shared/utils/isEqualValue';

describe('isEqualValue', () => {
  test('compares Decimal-tagged objects and Buffer/Uint8Array by value', () => {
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
