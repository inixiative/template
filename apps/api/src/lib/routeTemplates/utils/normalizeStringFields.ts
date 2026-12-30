/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import { SENSITIVE_FIELD_NAMES } from '@template/db/registries/sensitiveFields';
import { isEmptyObject, mapValues, pickBy } from 'es-toolkit';

const UNTRIMMED_FIELD_NAMES: ReadonlySet<string> = new Set([
  ...SENSITIVE_FIELD_NAMES,
  'currentPassword',
  'newPassword',
  'mjml',
]);

const isStringSchema = (field: z.ZodTypeAny): boolean =>
  field instanceof z.ZodString || field instanceof z.ZodStringFormat;

const unwrapField = (
  field: z.ZodTypeAny,
  nullable = false,
): { inner: z.ZodTypeAny; nullable: boolean } => {
  if (field instanceof z.ZodOptional || field instanceof z.ZodDefault) {
    return unwrapField(field.unwrap() as z.ZodTypeAny, nullable);
  }
  if (field instanceof z.ZodNullable) {
    return unwrapField(field.unwrap() as z.ZodTypeAny, true);
  }
  return { inner: field, nullable };
};

type ValueNormalizer = (value: unknown) => unknown;

const trimString: ValueNormalizer = (value) => (typeof value === 'string' ? value.trim() : value);

const trimNullableString: ValueNormalizer = (value) =>
  typeof value === 'string' ? value.trim() || null : value;

const buildValueNormalizer = (field: z.ZodTypeAny): ValueNormalizer | null => {
  const { inner, nullable } = unwrapField(field);
  if (isStringSchema(inner)) return nullable ? trimNullableString : trimString;

  if (inner instanceof z.ZodArray) {
    const normalizeItem = buildValueNormalizer(inner.element as z.ZodTypeAny);
    return normalizeItem
      ? (value) => (Array.isArray(value) ? value.map(normalizeItem) : value)
      : null;
  }

  if (inner instanceof z.ZodObject) {
    const fieldNormalizers = pickBy(
      mapValues(inner.shape as Record<string, z.ZodTypeAny>, (child, key) =>
        UNTRIMMED_FIELD_NAMES.has(key) ? null : buildValueNormalizer(child),
      ),
      (normalizer): normalizer is ValueNormalizer => normalizer !== null,
    );
    if (isEmptyObject(fieldNormalizers)) return null;
    return (value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
      return mapValues(value as Record<string, unknown>, (fieldValue, key) => {
        const normalize = fieldNormalizers[key];
        return normalize ? normalize(fieldValue) : fieldValue;
      });
    };
  }

  return null;
};

export const normalizeStringFields = (
  shape: Record<string, z.ZodTypeAny>,
): Record<string, z.ZodTypeAny> =>
  mapValues(shape, (field, key) => {
    if (UNTRIMMED_FIELD_NAMES.has(key)) return field;
    const normalizer = buildValueNormalizer(field);
    return normalizer ? z.preprocess(normalizer, field) : field;
  });
