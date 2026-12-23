import { describe, expect, it } from 'bun:test';
import { coerceValueForField } from '#/lib/prisma/searchToPrismaWhere/specificSearch/coerceValueForField';
import { coerceValueToScalarType } from '#/lib/prisma/searchToPrismaWhere/specificSearch/coerceValueToScalarType';
import { enumField, scalarField } from '#tests/utils/modelFields';

describe('coerceValueForField', () => {
  describe('String and enum types', () => {
    it('returns string values unchanged and rejects non-strings', () => {
      expect(coerceValueForField(scalarField('String'), 'foo', 'field')).toBe('foo');
      expect(coerceValueForField(scalarField('String'), '', 'field')).toBe('');
      expect(() => coerceValueForField(scalarField('String'), 123, 'field')).toThrow(
        /Cannot coerce/,
      );
    });

    it('returns an allowed enum value and rejects any other', () => {
      expect(
        coerceValueForField(
          enumField('PlatformRole', ['user', 'superadmin']),
          'superadmin',
          'field',
        ),
      ).toBe('superadmin');
      for (const value of ['not-a-real-role', 123])
        expect(() =>
          coerceValueForField(enumField('PlatformRole', ['user', 'superadmin']), value, 'field'),
        ).toThrow(`Value '${value}' is not valid for field 'field'. Valid: user, superadmin.`);
    });
  });

  describe('Int', () => {
    it('coerces numeric strings to numbers', () => {
      expect(coerceValueForField(scalarField('Int'), '42', 'field')).toBe(42);
      expect(coerceValueForField(scalarField('Int'), '-7', 'field')).toBe(-7);
      expect(coerceValueForField(scalarField('Int'), '0', 'field')).toBe(0);
    });

    it('passes through numbers unchanged', () => {
      expect(coerceValueForField(scalarField('Int'), 99, 'field')).toBe(99);
    });

    it('throws on non-numeric or blank inputs', () => {
      expect(() => coerceValueForField(scalarField('Int'), 'abc', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Int'), 'NaN', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Int'), '', 'field')).toThrow(/Cannot coerce/);
      expect(() => coerceValueForField(scalarField('Int'), '   ', 'field')).toThrow(
        /Cannot coerce/,
      );
    });

    it('rejects non-integer floats (Prisma Int would error at query time)', () => {
      expect(() => coerceValueForField(scalarField('Int'), '3.5', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Int'), 3.5, 'field')).toThrow(/Cannot coerce/);
    });
  });

  describe('BigInt', () => {
    it('coerces integer strings and numbers to bigint', () => {
      expect(coerceValueForField(scalarField('BigInt'), '42', 'field')).toBe(42n);
      expect(coerceValueForField(scalarField('BigInt'), 42, 'field')).toBe(42n);
    });

    it('throws on non-integer or non-numeric inputs', () => {
      expect(() => coerceValueForField(scalarField('BigInt'), '3.5', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('BigInt'), 'abc', 'field')).toThrow(
        /Cannot coerce/,
      );
    });
  });

  describe('Float', () => {
    it('coerces numeric strings (integer or decimal) to numbers', () => {
      expect(coerceValueForField(scalarField('Float'), '3.5', 'field')).toBe(3.5);
      expect(coerceValueForField(scalarField('Float'), '42', 'field')).toBe(42);
    });

    it('throws on non-numeric or blank inputs', () => {
      expect(() => coerceValueForField(scalarField('Float'), 'abc', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Float'), '', 'field')).toThrow(/Cannot coerce/);
      expect(() => coerceValueForField(scalarField('Float'), '   ', 'field')).toThrow(
        /Cannot coerce/,
      );
    });
  });

  describe('Decimal', () => {
    it('accepts decimal strings and finite numbers without losing precision', () => {
      expect(coerceValueForField(scalarField('Decimal'), '12.34567890123456789', 'field')).toBe(
        '12.34567890123456789',
      );
      expect(coerceValueForField(scalarField('Decimal'), '-0.5', 'field')).toBe('-0.5');
      expect(coerceValueForField(scalarField('Decimal'), 42.25, 'field')).toBe(42.25);
    });

    it('rejects non-decimal strings and non-finite numbers', () => {
      expect(() => coerceValueForField(scalarField('Decimal'), 'abc', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Decimal'), '', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() =>
        coerceValueForField(scalarField('Decimal'), Number.POSITIVE_INFINITY, 'field'),
      ).toThrow(/Cannot coerce/);
    });
  });

  describe('coerceValueToScalarType', () => {
    it('coerces booleans and boolean strings and rejects invalid values', () => {
      expect(coerceValueToScalarType('Boolean', true, 'field')).toBe(true);
      expect(coerceValueToScalarType('Boolean', false, 'field')).toBe(false);
      expect(coerceValueToScalarType('Boolean', 'true', 'field')).toBe(true);
      expect(coerceValueToScalarType('Boolean', 'false', 'field')).toBe(false);
      expect(() => coerceValueToScalarType('Boolean', 'yes', 'field')).toThrow(/Cannot coerce/);
    });
  });

  describe('Boolean', () => {
    it('passes through real booleans', () => {
      expect(coerceValueForField(scalarField('Boolean'), true, 'field')).toBe(true);
      expect(coerceValueForField(scalarField('Boolean'), false, 'field')).toBe(false);
    });

    it("coerces 'true' and 'false' strings", () => {
      expect(coerceValueForField(scalarField('Boolean'), 'true', 'field')).toBe(true);
      expect(coerceValueForField(scalarField('Boolean'), 'false', 'field')).toBe(false);
    });

    it("rejects '1', 'yes', or non-boolean strings", () => {
      expect(() => coerceValueForField(scalarField('Boolean'), '1', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Boolean'), 'yes', 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Boolean'), 0, 'field')).toThrow(
        /Cannot coerce/,
      );
    });
  });

  describe('DateTime', () => {
    it('coerces ISO strings', () => {
      const result = coerceValueForField(scalarField('DateTime'), '2026-05-10T12:00:00Z', 'field');
      expect(result).toBeInstanceOf(Date);
      expect((result as Date).toISOString()).toBe('2026-05-10T12:00:00.000Z');
    });

    it('coerces numeric ms-timestamp (number form)', () => {
      const result = coerceValueForField(scalarField('DateTime'), 1715353200000, 'field');
      expect(result).toBeInstanceOf(Date);
      expect((result as Date).getTime()).toBe(1715353200000);
    });

    it('coerces numeric ms-timestamp (string form)', () => {
      const result = coerceValueForField(scalarField('DateTime'), '1715353200000', 'field');
      expect(result).toBeInstanceOf(Date);
      expect((result as Date).getTime()).toBe(1715353200000);
    });

    it('throws on garbage strings', () => {
      expect(() => coerceValueForField(scalarField('DateTime'), 'not-a-date', 'field')).toThrow(
        /Cannot coerce/,
      );
    });
  });

  describe('arrays', () => {
    it('maps over arrays for in/notIn operands', () => {
      expect(coerceValueForField(scalarField('Int'), ['1', '2', '3'], 'field')).toEqual([1, 2, 3]);
    });

    it('throws on first uncoercible element', () => {
      expect(() => coerceValueForField(scalarField('Int'), ['1', 'bad'], 'field')).toThrow(
        /Cannot coerce/,
      );
    });
  });

  describe('null + boolean symbols', () => {
    it('null passes through untouched for any field (is-null sentinel)', () => {
      expect(coerceValueForField(scalarField('Int'), null, 'field')).toBe(null);
      expect(coerceValueForField(scalarField('DateTime'), null, 'field')).toBe(null);
      expect(coerceValueForField(scalarField('String'), null, 'field')).toBe(null);
    });

    it('a boolean is accepted only for a Boolean field', () => {
      expect(coerceValueForField(scalarField('Boolean'), true, 'field')).toBe(true);
      expect(coerceValueForField(scalarField('Boolean'), false, 'field')).toBe(false);
    });

    it('a boolean on a non-Boolean field is rejected (no invalid Prisma filter)', () => {
      expect(() => coerceValueForField(scalarField('DateTime'), true, 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() => coerceValueForField(scalarField('Int'), true, 'field')).toThrow(/Cannot coerce/);
      expect(() => coerceValueForField(scalarField('String'), false, 'field')).toThrow(
        /Cannot coerce/,
      );
      expect(() =>
        coerceValueForField(enumField('PlatformRole', ['user', 'superadmin']), true, 'field'),
      ).toThrow(/is not valid for field/);
    });
  });
});
