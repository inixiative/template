/**
 * @atlas
 * @kind transformer
 * @partOf infrastructure:prisma
 * @uses none
 *
 * null (the `[:]` is-null wire symbol) passes through untouched for any field —
 * nullability per operator/column is enforced by `buildWhereClause` via
 * `fieldFilterCapability`. Booleans are only accepted for Boolean fields, and
 * String/enum fields reject non-string wire values (such as `[$]` numbers) with 400
 * rather than crashing Prisma at query time.
 */
import type { FieldEntry } from '@inixiative/field-map';
import { makeError } from '#/lib/errors';

type Coercer = (value: unknown) => unknown;

const COERCERS: Record<string, Coercer> = {
  String: (value) => {
    if (typeof value === 'string') return value;
    throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to String` });
  },

  Int: (value) => {
    if (typeof value === 'string' && value.trim() === '')
      throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Int` });
    const num = typeof value === 'number' ? value : Number(value);
    // isFinite alone accepts floats like 3.5; Prisma's Int field then errors at query time with an
    // unhelpful "expected Int got Float" — reject at the coercion boundary so the 400 is precise.
    if (!Number.isFinite(num) || !Number.isInteger(num))
      throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Int` });
    return num;
  },

  BigInt: (value) => {
    if (typeof value === 'bigint') return value;
    if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
    if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
    throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to BigInt` });
  },

  Float: (value) => {
    if (typeof value === 'string' && value.trim() === '')
      throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Float` });
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(num))
      throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Float` });
    return num;
  },

  Decimal: (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && /^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return value;
    throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Decimal` });
  },

  Boolean: (value) => {
    if (typeof value === 'boolean') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to Boolean` });
  },

  DateTime: (value) => {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime()))
        throw makeError({ status: 400, message: 'Invalid Date instance' });
      return value;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      const d = new Date(value);
      if (Number.isNaN(d.getTime()))
        throw makeError({
          status: 400,
          message: `Cannot coerce ${JSON.stringify(value)} to DateTime`,
        });
      return d;
    }
    if (typeof value === 'string') {
      // Numeric ms-timestamp string (`'1715353200000'`) first, then ISO.
      if (/^-?\d+$/.test(value)) {
        const d = new Date(Number(value));
        if (!Number.isNaN(d.getTime())) return d;
      }
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) return d;
    }
    throw makeError({ status: 400, message: `Cannot coerce ${JSON.stringify(value)} to DateTime` });
  },

  // Json filters carry their own values (path / string_contains / …) and are
  // handled by buildJsonWhere, not coercion — pass through unchanged.
};

export const fieldTypeLabel = (field: FieldEntry): string =>
  field.kind === 'enum' ? 'enum' : field.type;

export const coerceBooleanValue = (value: unknown): boolean => COERCERS.Boolean(value) as boolean;

export const coerceValueForField = (field: FieldEntry, value: unknown): unknown => {
  // null is the `[:]` is-null wire symbol — valid when allowed by fieldFilterCapability.
  if (value === null) return value;
  if (Array.isArray(value)) return value.map((item) => coerceValueForField(field, item));
  if (typeof value === 'boolean') {
    if (field.kind === 'scalar' && field.type === 'Boolean') return value;
    throw makeError({
      status: 400,
      message: `Cannot coerce ${JSON.stringify(value)} to ${fieldTypeLabel(field)}`,
    });
  }
  if (field.kind === 'enum') {
    if (typeof value === 'string') return value;
    throw makeError({
      status: 400,
      message: `Cannot coerce ${JSON.stringify(value)} to ${fieldTypeLabel(field)}`,
    });
  }
  if (field.kind !== 'scalar') return value; // relations pass through
  return COERCERS[field.type]?.(value) ?? value;
};
