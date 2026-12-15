/**
 * @atlas
 * @kind schema
 * @partOf infrastructure:storage
 * @uses none
 */
import { z } from '@hono/zod-openapi';

export const presignedPostSchema = z.object({
  url: z.string().url(),
  fields: z.record(z.string(), z.string()),
  expiresAt: z.coerce.date(),
});

export const presignedGetSchema = z.object({
  url: z.string().url(),
  expiresAt: z.coerce.date(),
});
