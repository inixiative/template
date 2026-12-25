/**
 * @atlas
 * @kind transformer
 * @partOf infrastructure:prisma
 * @uses none
 */
import { makeError } from '#/lib/errors';

const numberOf = (value: unknown): number => {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : Number.NaN;
};

const dateOf = (value: unknown): Date | undefined => {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const isTimestamp = typeof value === 'number' || /^-?\d+$/.test(value);
  const date = new Date(isTimestamp ? Number(value) : value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

// Each returns undefined for a value its type cannot hold.
const COERCERS: Record<string, (value: unknown) => unknown> = {
  String: (value) => (typeof value === 'string' ? value : undefined),
  Int: (value) => (Number.isInteger(numberOf(value)) ? numberOf(value) : undefined),
  BigInt: (value) =>
    Number.isInteger(value) || (typeof value === 'string' && /^-?\d+$/.test(value))
      ? BigInt(value as string | number)
      : undefined,
  Float: (value) => (Number.isFinite(numberOf(value)) ? numberOf(value) : undefined),
  // Decimal text goes to Prisma as written, so no digit is lost to a float.
  Decimal: (value) =>
    Number.isFinite(value) || (typeof value === 'string' && /^-?(?:\d+\.?\d*|\.\d+)$/.test(value))
      ? value
      : undefined,
  Boolean: (value) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return undefined;
  },
  DateTime: dateOf,
};

export const coerceValueToScalarType = (type: string, value: unknown, path: string): unknown => {
  const coerced = COERCERS[type](value);
  if (coerced !== undefined) return coerced;
  throw makeError({
    status: 400,
    message: `Cannot coerce ${JSON.stringify(value)} to ${type} for field '${path}'.`,
  });
};
