/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { z } from '@hono/zod-openapi';

const DAY_MS = 86_400_000;
export const MAX_EXPIRY_RELATIVE_MS = 100 * 365 * DAY_MS;

const relativeExpirySchema = z
  .object({
    relativeMs: z.number().int().positive().max(MAX_EXPIRY_RELATIVE_MS),
  })
  .strict()
  .openapi({
    description: 'Relative duration in milliseconds from server request time',
    example: { relativeMs: 7 * DAY_MS },
  });

export const expiryInputSchema = z
  .union([
    z.iso
      .datetime({ offset: true })
      .refine((value) => new Date(value).getUTCFullYear() >= 1, {
        message: 'Expiration year must be 0001 or later',
      })
      .openapi({
        description: 'Absolute ISO 8601 expiration timestamp',
        example: '2027-01-01T00:00:00.000Z',
      }),
    relativeExpirySchema,
    z.null(),
  ])
  .transform((value): Date | null => {
    if (value === null) return null;
    if (typeof value === 'string') return new Date(value);
    return new Date(Date.now() + value.relativeMs);
  })
  .openapi({
    description:
      'Expiration as an ISO 8601 timestamp, a relative duration { relativeMs } anchored to server time, or null for never expires',
  });
